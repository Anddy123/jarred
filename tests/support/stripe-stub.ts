import { randomBytes } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import Stripe from "stripe";
import { createPromoStub, type PromoStub } from "./stripe-stub-promos.ts";

// A local stand-in for the parts of Stripe the app uses: Checkout sessions, a
// hosted payment page, promotion codes (stripe-stub-promos.ts), and webhooks
// signed the way Stripe signs them. Point the
// app at it with STRIPE_API_BASE_URL. Nothing here reaches the internet.

type StubSession = Record<string, unknown> & {
  id: string;
  status: "open" | "complete" | "expired";
  payment_status: "unpaid" | "paid" | "no_payment_required";
  amount_total: number;
  success_url: string;
  cancel_url: string;
};

export interface StripeStub {
  url: string;
  sessions: Map<string, StubSession>;
  /** Parameters of each session as the app sent them, by session id. */
  requests: Map<string, Record<string, string>>;
  promos: PromoStub;
  /** What a customer typing a promotion code on the payment page does. */
  applyPromotionCode(sessionId: string, code: string): StubSession;
  /**
   * Breaks the next request whose path matches: `lose` does the work but drops
   * the connection before answering, every retry included; `refuse` answers 500.
   */
  breakNext(path: RegExp, how: "lose" | "refuse"): void;
  markPaid(sessionId: string): StubSession;
  /** A webhook request for a session, signed with `webhookSecret`. */
  webhook(type: string, sessionId: string): { body: string; signature: string };
  close(): Promise<void>;
}

const signer = new Stripe("sk_test_stub");
const id = (prefix: string) => `${prefix}_${randomBytes(12).toString("hex")}`;

async function readForm(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Object.fromEntries(
    new URLSearchParams(Buffer.concat(chunks).toString("utf8")),
  );
}

export async function startStripeStub({
  port = 0,
  webhookSecret,
  webhookUrl,
}: {
  port?: number;
  webhookSecret: string;
  /** Where paying on the hosted page sends its webhook. */
  webhookUrl?: string;
}): Promise<StripeStub> {
  const sessions: StripeStub["sessions"] = new Map();
  const requests: StripeStub["requests"] = new Map();
  const promos = createPromoStub();
  /** The promotion code entered on each session. */
  const entered = new Map<string, string>();
  const faults: { path: RegExp; how: "lose" | "refuse"; key?: string }[] = [];
  const answered = new Map<string, { status: number; body: unknown }>();
  let baseUrl = "";

  function createSession(form: Record<string, string>): StubSession {
    const sessionId = id("cs_test");
    const metadata: Record<string, string> = {};
    for (const [key, value] of Object.entries(form)) {
      const name = /^metadata\[(.+)\]$/.exec(key)?.[1];
      if (name) metadata[name] = value;
    }
    const session: StubSession = {
      id: sessionId,
      object: "checkout.session",
      mode: form.mode,
      status: "open",
      payment_status: "unpaid",
      amount_total: Number(form["line_items[0][price_data][unit_amount]"]),
      currency: "usd",
      customer_email: form.customer_email,
      client_reference_id: form.client_reference_id,
      expires_at: Number(form.expires_at),
      metadata,
      payment_intent: null,
      success_url: form.success_url,
      cancel_url: form.cancel_url,
      url: `${baseUrl}/pay/${sessionId}`,
    };
    sessions.set(sessionId, session);
    requests.set(sessionId, form);
    return session;
  }

  function getSession(sessionId: string): StubSession {
    const session = sessions.get(sessionId);
    if (!session) throw new Error(`No such checkout session: ${sessionId}`);
    return session;
  }

  function applyPromotionCode(sessionId: string, code: string): StubSession {
    const session = getSession(sessionId);
    if (requests.get(sessionId)?.allow_promotion_codes !== "true") {
      throw new Error("This session does not take promotion codes");
    }
    const { promo, total } = promos.discount(code, session.amount_total);
    session.amount_total = total;
    entered.set(sessionId, promo.id);
    return session;
  }

  function markPaid(sessionId: string): StubSession {
    const session = getSession(sessionId);
    if (session.status !== "open") throw new Error("Session is not open");
    session.status = "complete";
    if (session.amount_total === 0) {
      // Nothing to charge, so Stripe makes no payment intent.
      session.payment_status = "no_payment_required";
    } else {
      session.payment_status = "paid";
      session.payment_intent = id("pi");
    }
    const promoId = entered.get(sessionId);
    if (promoId) promos.redeem(promoId);
    return session;
  }

  function webhook(type: string, sessionId: string) {
    const body = JSON.stringify({
      id: id("evt"),
      object: "event",
      type,
      created: Math.floor(Date.now() / 1000),
      livemode: false,
      data: { object: getSession(sessionId) },
    });
    const signature = signer.webhooks.generateTestHeaderString({
      payload: body,
      secret: webhookSecret,
    });
    return { body, signature };
  }

  async function sendWebhook(type: string, sessionId: string) {
    if (!webhookUrl) throw new Error("The stub has no webhookUrl");
    const { body, signature } = webhook(type, sessionId);
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "stripe-signature": signature },
      body,
    });
    if (!response.ok) console.error("[stripe-stub] webhook", response.status);
  }

  const server = createServer(async (request, response) => {
    const { pathname, searchParams } = new URL(
      request.url ?? "/",
      "http://stub",
    );
    const key = String(request.headers["idempotency-key"] ?? "");
    const fault = faults.find(
      (entry) => entry.path.test(pathname) && (!entry.key || entry.key === key),
    );
    const json = (status: number, body: unknown) => {
      if (key) answered.set(key, { status, body });
      if (fault?.how === "lose") {
        fault.key = key;
        request.destroy();
        return;
      }
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(body));
    };
    if (fault?.how === "refuse") {
      response.writeHead(500, {
        "content-type": "application/json",
        "stripe-should-retry": "false",
      });
      response.end(JSON.stringify({ error: { message: "Broken on purpose" } }));
      faults.splice(faults.indexOf(fault), 1);
      return;
    }
    const replay = key && answered.get(key);
    if (replay) {
      json(replay.status, replay.body);
      return;
    }
    try {
      const [, root, ...rest] = pathname.split("/");

      if (root === "pay" && request.method === "GET") {
        const session = getSession(rest[0]);
        response.writeHead(200, { "content-type": "text/html" });
        response.end(`<!doctype html><title>Stub Checkout</title>
          <h1>Pay $${session.amount_total / 100}</h1>
          <form method="post">
            <label>Promotion code <input name="code"></label>
            <button>Apply</button>
          </form>
          <form method="post">
            <button>Pay</button>
            <button name="webhook" value="late">Pay, webhook late</button>
          </form>
          <a href="${session.cancel_url}">Cancel</a>`);
        return;
      }
      if (root === "pay" && request.method === "POST") {
        const { webhook: timing, code } = await readForm(request);
        if (code !== undefined) {
          try {
            applyPromotionCode(rest[0], code);
          } catch {
            response.writeHead(200, { "content-type": "text/html" });
            response.end("<!doctype html><p>This code is invalid.</p>");
            return;
          }
          response.writeHead(303, { location: `/pay/${rest[0]}` });
          response.end();
          return;
        }
        const session = markPaid(rest[0]);
        const send = () =>
          sendWebhook("checkout.session.completed", session.id).catch(
            console.error,
          );
        if (timing === "late") setTimeout(send, 3_000);
        else await send();
        response.writeHead(303, {
          location: session.success_url.replace(
            "{CHECKOUT_SESSION_ID}",
            session.id,
          ),
        });
        response.end();
        return;
      }

      if (pathname === "/v1/checkout/sessions" && request.method === "POST") {
        json(200, createSession(await readForm(request)));
        return;
      }
      const promoAnswer = await promos.handle(
        request.method ?? "GET",
        pathname,
        searchParams,
        () => readForm(request),
      );
      if (promoAnswer) {
        json(200, promoAnswer);
        return;
      }
      const [, sessionId, action] =
        /^\/v1\/checkout\/sessions\/([^/]+)(?:\/(expire))?$/.exec(pathname) ??
        [];
      if (sessionId) {
        const session = getSession(sessionId);
        if (action === "expire") {
          if (session.status !== "open") throw new Error("Session is not open");
          session.status = "expired";
        }
        json(200, session);
        return;
      }
      json(404, { error: { message: `The stub has no ${pathname}` } });
    } catch (error) {
      json(400, {
        error: {
          type: "invalid_request_error",
          message: error instanceof Error ? error.message : String(error),
        },
      });
    }
  });

  await new Promise<void>((resolve) =>
    server.listen(port, "127.0.0.1", resolve),
  );
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  return {
    url: baseUrl,
    sessions,
    requests,
    promos,
    applyPromotionCode,
    breakNext: (path, how) => void faults.push({ path, how }),
    markPaid,
    webhook,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
