"use client";

import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@ui-sdk/react/alert-dialog";
import {
  cancelMySession,
  type CancelMySessionResult,
} from "@/app/portal/sessions/actions";
import { Button } from "@/components/ui/button";
import type { CancelOutcome } from "@/data/booking/cancel-window";
import type { UpcomingSession } from "./upcoming-sessions";

/** What cancelling does, said before the client confirms. */
export function outcomeText(outcome: CancelOutcome, hours: number): string {
  switch (outcome) {
    case "credit-back":
      return `It's more than ${hours} hours away, so the session goes back on your balance to book another time.`;
    case "credit-used":
      return `It's less than ${hours} hours away, inside the late-cancel window, so this session counts as used.`;
    case "slot-only":
      return "Nothing is taken off your balance. The time opens up for someone else.";
  }
}

interface CancelSessionDialogProps {
  session: UpcomingSession;
  lateCancelHours: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCancelled: (result: Extract<CancelMySessionResult, { ok: true }>) => void;
  /** Where focus goes on closing: the row's own button is gone by then. */
  finalFocus: () => HTMLElement | null;
}

export function CancelSessionDialog({
  session,
  lateCancelHours,
  open,
  onOpenChange,
  onCancelled,
  finalFocus,
}: CancelSessionDialogProps) {
  async function cancel() {
    const result = await cancelMySession({ bookingId: session.id }).catch(
      () => ({
        ok: false as const,
        error: "Could not reach the server. Try again.",
      }),
    );
    // A rejection keeps the dialog open and shows the message.
    if (!result.ok) throw new Error(result.error);
    onCancelled(result);
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={onOpenChange}
      pendingAnnouncement="Cancelling your session"
    >
      <AlertDialogBackdrop className="dialog-backdrop fixed inset-0 bg-bg-sunken/80" />
      <AlertDialogContent
        finalFocus={finalFocus}
        className="dialog-popup fixed inset-0 m-auto h-fit max-h-[calc(100dvh-40px)] w-[min(440px,calc(100vw-40px))] overflow-y-auto border border-line bg-surface p-[24px] text-text"
      >
        <AlertDialogTitle className="type-display text-[36px] font-extrabold">
          Cancel this session?
        </AlertDialogTitle>
        <AlertDialogDescription className="mt-[14px] text-[15px] leading-[1.6] text-text-2">
          {session.serviceName}, {session.dayLabel} at {session.timeLabel}.{" "}
          {outcomeText(session.outcome, lateCancelHours)}
        </AlertDialogDescription>

        <AlertDialogClose
          value="confirm"
          action={cancel}
          render={(props, state) => (
            <>
              <p
                role="alert"
                className="mt-[14px] text-[14px] text-warning empty:hidden"
              >
                {state.error instanceof Error && state.error.message}
              </p>
              <div className="mt-[20px] flex flex-wrap gap-[12px]">
                <AlertDialogClose
                  render={
                    <Button
                      variant="secondary"
                      size="sm"
                      className="aria-disabled:opacity-35"
                    />
                  }
                >
                  Keep session
                </AlertDialogClose>
                <Button
                  {...props}
                  size="sm"
                  className="aria-disabled:opacity-35"
                >
                  {state.pending ? "Cancelling…" : "Cancel session"}
                </Button>
              </div>
            </>
          )}
        />
      </AlertDialogContent>
    </AlertDialog>
  );
}
