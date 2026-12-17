"use client";

import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@ui-sdk/react/alert-dialog";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { useState } from "react";
import { cancelSession } from "@/app/admin/bookings/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { UpcomingBooking } from "@/data/admin-bookings";

interface CancelDialogProps {
  booking: UpcomingBooking;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCancelled: (alreadyCancelled: boolean) => void;
  /** Where focus goes on closing: the row's own button is gone by then. */
  finalFocus: () => HTMLElement | null;
}

/** Give it a `key` per opening, so the credit choice starts out as returned. */
export function CancelDialog({
  booking,
  open,
  onOpenChange,
  onCancelled,
  finalFocus,
}: CancelDialogProps) {
  const [returnCredit, setReturnCredit] = useState(true);

  async function cancel() {
    const result = await cancelSession({
      bookingId: booking.id,
      returnCredit,
    }).catch(() => ({
      ok: false as const,
      error: "Could not reach the server. Try again.",
    }));
    // A rejection keeps the dialog open and shows the message.
    if (!result.ok) throw new Error(result.error);
    onCancelled(result.alreadyCancelled);
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={onOpenChange}
      pendingAnnouncement="Cancelling the session"
    >
      <AlertDialogBackdrop className="dialog-backdrop fixed inset-0 bg-bg-sunken/80" />
      <AlertDialogContent
        finalFocus={finalFocus}
        className="dialog-popup fixed inset-0 m-auto h-fit max-h-[calc(100dvh-40px)] w-[min(460px,calc(100vw-40px))] overflow-y-auto border border-line bg-surface p-[24px] text-text"
      >
        <AlertDialogTitle className="type-display text-[36px] font-extrabold">
          Cancel this session?
        </AlertDialogTitle>
        <AlertDialogDescription className="mt-[14px] text-[15px] leading-[1.6] wrap-anywhere text-text-2">
          {booking.name}, {booking.day} at {booking.time}. They get an email,
          and the time opens up for booking again.
        </AlertDialogDescription>

        {booking.funding !== "none" && (
          <Field className="mt-[18px] flex items-start gap-[12px] border border-line p-[14px]">
            <Checkbox
              checked={returnCredit}
              onCheckedChange={(checked) => setReturnCredit(checked === true)}
            />
            <FieldLabel className="text-[14px] leading-[1.5] text-text-2">
              Return the session to their balance. Uncheck to count it as used.
            </FieldLabel>
          </Field>
        )}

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
