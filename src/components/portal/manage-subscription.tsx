"use client";

import { useActionState } from "react";
import {
  openBillingPortal,
  type BillingPortalState,
} from "@/app/portal/actions";
import { Button } from "@/components/ui/button";

const initial: BillingPortalState = { error: null };

export function ManageSubscription() {
  const [{ error }, open, pending] = useActionState(openBillingPortal, initial);

  return (
    <form action={open} className="mt-[14px]">
      <Button
        type="submit"
        variant="secondary"
        size="sm"
        disabled={pending}
        aria-busy={pending}
      >
        {pending ? "Opening Stripe…" : "Manage subscription"}
      </Button>
      <p
        role="status"
        className="mt-[10px] text-[14px] text-warning empty:hidden"
      >
        {error}
      </p>
    </form>
  );
}
