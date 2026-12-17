import { signOut } from "@/app/login/actions";
import { cn } from "@/lib/utils";

// Sign-out is a POST server action (not a GET link) so it can't be triggered by
// a cross-site navigation. The action clears the Supabase cookies and redirects.
export function SignOutButton({ className }: { className?: string }) {
  return (
    <form action={signOut}>
      <button
        type="submit"
        className={cn(
          "press type-label-sm text-muted fine-hover:text-text",
          className,
        )}
      >
        Sign out
      </button>
    </form>
  );
}
