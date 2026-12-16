"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { MonoLabel } from "@/components/ui/mono-label";
import { PictureSlot } from "@/components/ui/picture-slot";
import type { ContentPhotoSlot } from "@/data/types";
import {
  type ActionResult,
  uploadPhotoAction,
} from "@/app/admin/content/actions";

// Per-section photo upload. Its own <form> (not nested in the save form) posts
// a File to the upload server action, which re-encodes with sharp, strips EXIF,
// stores it in Supabase Storage and persists the URL. The slot indicates which
// photo this targets.
export function PhotoUpload({
  target,
  url,
  label,
}: {
  target: ContentPhotoSlot;
  url: string | null;
  label: string;
}) {
  const [state, formAction, pending] = useActionState<
    ActionResult | undefined,
    FormData
  >(uploadPhotoAction, undefined);

  const current = state?.ok && state.photoUrl ? state.photoUrl : url;

  return (
    <form action={formAction} className="flex flex-col gap-[8px]">
      <div className="flex items-center justify-between gap-[12px]">
        <MonoLabel size="sm">{label}</MonoLabel>
        {state && !state.ok && state.message && (
          <MonoLabel size="sm" role="alert" tone="warning">
            {state.message}
          </MonoLabel>
        )}
      </div>
      <PictureSlot
        src={current}
        alt=""
        placeholder="No photo yet · upload one below"
        className="aspect-video border border-dashed border-line-strong"
      />
      <input type="hidden" name="slot" value={target.slot} />
      {target.slot === "testimonial" && (
        <input type="hidden" name="testimonialId" value={target.testimonialId} />
      )}
      <div className="flex flex-wrap items-center gap-[12px]">
        <input
          type="file"
          name="photo"
          accept="image/jpeg,image/png,image/webp,image/avif"
          required
          className="min-w-0 flex-1 text-[14px] text-muted file:mr-[12px] file:press file:cursor-pointer file:rounded-[2px] file:border file:border-line-strong file:bg-surface file:px-[14px] file:py-[8px] file:text-text"
        />
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Uploading…" : "Upload photo"}
        </Button>
      </div>
    </form>
  );
}
