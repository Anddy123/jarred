"use client";

import { useActionState } from "react";
import { requestMagicLink, type LoginState } from "@/app/login/actions";
import { Button } from "@/components/ui/button";
import { MonoLabel } from "@/components/ui/mono-label";

const initial: LoginState = { ok: false, message: "" };

export function LoginForm() {
  const [state, formAction, pending] = useActionState(
    requestMagicLink,
    initial,
  );

  if (state.ok) {
    return (
      <div className="flex flex-col gap-[12px]" role="status">
        <MonoLabel as="div" size="sm">
          Link sent
        </MonoLabel>
        <p className="text-[16px]">{state.message}</p>
        <p className="text-[14px] text-muted">
          We sent a sign-in link to {state.email}. Open it on this device to
          continue.
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-[16px]">
      <label className="flex flex-col gap-[8px]">
        <MonoLabel as="span" size="sm">
          Email
        </MonoLabel>
        <input
          type="email"
          name="email"
          autoComplete="email"
          required
          placeholder="you@example.com"
          className="control rounded-[2px] border border-line bg-surface-2 p-[14px] text-[16px] text-text outline-none focus-visible:border-accent"
        />
      </label>

      {!state.ok && state.message && (
        <p className="text-[14px] text-warning" role="alert">
          {state.message}
        </p>
      )}

      <Button type="submit" disabled={pending} size="lg">
        {pending ? "Sending…" : "Send magic link"}
      </Button>
    </form>
  );
}
