import { randomBytes } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import Stripe from "stripe";
import { createPromoStub, type PromoStub } from "./stripe-stub-promos.ts";

// A local stand-in for the parts of Stripe the app uses: Checkout sessions, a
// hosted payment page, promotion codes (stripe-stub-promos.ts), subscriptions,
// the Billing Portal, and webhooks signed the way Stripe signs them. Point the
// app at it with STRIPE_API_BASE_URL. Nothing here reaches the internet.

type StubSession = Record<string, unknown> & {
  id: string;
  status: "open" | "complete" | "expired";
  payment_status: "unpaid" | "paid" | "no_payment_required";
  amount_total: number;
  success_url: string;
  cancel_url: string;
};

/** The fields of a Stripe subscription the app reads, in this API version. */
export interface StubSubscription {
  id: string;
  object: "subscription";
  customer: string;
  status: string;
  cancel_at: number | null;
  cancel_at_period_end: boolean;
  cancellation_details: { reason: string | null };
  metadata: Record<string, string>;
  items: {
    data: { current_period_start: number; current_period_end: number }[];
  };
}

interface SignedWebhook {
  body: string;
  signature: string;
}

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
  /** Made when a subscription-mode session is paid, by subscription id. */
  subscriptions: Map<string, StubSubscription>;
  /** Billing Portal sessions, by id. */
  billingSessions: Map<string, { customer: string; return_url: string }>;
  /** A webhook request for a session, signed with `webhookSecret`. */
  webhook(type: string, sessionId: string): SignedWebhook;
  /** A signed webhook for any object. `created` is in Unix seconds. */
  webhookFor(type: string, object: unknown, created?: number): SignedWebhook;
  close(): Promise<void>;
}

const signer = new Stripe("sk_test_stub");
const id = (prefix: string) => `${prefix}_${randomBytes(12).toString("hex")}`;

/** The `name[...]` fields of a form-encoded Stripe request. */
function fieldsUnder(form: Record<string, string>, name: string) {
  return Object.fromEntries(
    Object.entries(form).flatMap(([key, value]) =>
      key.startsWith(`${name}[`)
        ? [[key.slice(name.length + 1, -1), value]]
        : [],
    ),
  );
}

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
  const subscriptions: StripeStub["subscriptions"] = new Map();
  const billingSessions: StripeStub["billingSessions"] = new Map();
  const promos = createPromoStub();
  /** The promotion code entered on each session. */
  const entered = new Map<string, string>();
  const faults: { path: RegExp; how: "lose" | "refuse"; key?: string }[] = [];
  const answered = new Map<string, { status: number; body: unknown }>();
  let baseUrl = "";

  function createSession(form: Record<string, string>): StubSession {
    const sessionId = id("cs_test");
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
      metadata: fieldsUnder(form, "metadata"),
      payment_intent: null,
      subscription: null,
      customer: null,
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
    // With nothing to charge, Stripe makes no payment intent.
    const free = session.amount_total === 0;
    session.payment_status = free ? "no_payment_required" : "paid";
    if (session.mode === "subscription") {
      const subscription = createSubscription(requests.get(sessionId)!);
      session.subscription = subscription.id;
      session.customer = subscription.customer;
    } else if (!free) {
      session.payment_intent = id("pi");
    }
    const promoId = entered.get(sessionId);
    if (promoId) promos.redeem(promoId);
    return session;
  }

  function createSubscription(form: Record<string, string>): StubSubscription {
    const start = Math.floor(Date.now() / 1000);
    const subscription: StubSubscription = {
      id: id("sub"),
      object: "subscription",
      customer: id("cus"),
      status: "active",
      cancel_at: null,
      cancel_at_period_end: false,
      cancellation_details: { reason: null },
      metadata: fieldsUnder(form, "subscription_data[metadata]"),
      items: {
        data: [
          {
            current_period_start: start,
            current_period_end: start + 30 * 24 * 60 * 60,
          },
        ],
      },
    };
    subscriptions.set(subscription.id, subscription);
    return subscription;
  }

  function webhookFor(
    type: string,
    object: unknown,
    created = Math.floor(Date.now() / 1000),
  ): SignedWebhook {
    const body = JSON.stringify({
      id: id("evt"),
      object: "event",
      type,
      created,
      livemode: false,
      data: { object },
    });
    const signature = signer.webhooks.generateTestHeaderString({
      payload: body,
      secret: webhookSecret,
    });
    return { body, signature };
  }

  const webhook = (type: string, sessionId: string) =>
    webhookFor(type, getSession(sessionId));

  async function sendWebhook(type: string, object: unknown) {
    if (!webhookUrl) throw new Error("The stub has no webhookUrl");
    const { body, signature } = webhookFor(type, object);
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
        // Stripe announces the subscription before the Checkout session.
        const subscription = subscriptions.get(String(session.subscription));
        const send = async () => {
          try {
            if (subscription) {
              await sendWebhook("customer.subscription.created", subscription);
            }
            await sendWebhook("checkout.session.completed", session);
          } catch (error) {
            console.error(error);
          }
        };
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

      if (root === "billing") {
        const billing = billingSessions.get(rest[0]);
        if (!billing) throw new Error(`No such portal session: ${rest[0]}`);
        if (request.method === "GET") {
          response.writeHead(200, { "content-type": "text/html" });
          response.end(`<!doctype html><title>Stub Billing Portal</title>
            <h1>Manage your subscription</h1>
            <form method="post"><button>Cancel now</button></form>
            <a href="${billing.return_url}">Return</a>`);
          return;
        }
        for (const subscription of subscriptions.values()) {
          if (subscription.customer !== billing.customer) continue;
          subscription.status = "canceled";
          subscription.cancellation_details = {
            reason: "cancellation_requested",
          };
          await sendWebhook("customer.subscription.deleted", subscription);
        }
        response.writeHead(303, { location: billing.return_url });
        response.end();
        return;
      }
      if (
        pathname === "/v1/billing_portal/sessions" &&
        request.method === "POST"
      ) {
        const form = await readForm(request);
        const billingId = id("bps");
        billingSessions.set(billingId, {
          customer: form.customer,
          return_url: form.return_url,
        });
        json(200, {
          id: billingId,
          object: "billing_portal.session",
          url: `${baseUrl}/billing/${billingId}`,
        });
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
    subscriptions,
    billingSessions,
    promos,
    applyPromotionCode,
    breakNext: (path, how) => void faults.push({ path, how }),
    markPaid,
    webhook,
    webhookFor,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
