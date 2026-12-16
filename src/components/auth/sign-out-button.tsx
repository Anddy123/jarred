import { signOut } from "@/app/login/actions";

// Sign-out is a POST server action (not a GET link) so it can't be triggered by
// a cross-site navigation. The action clears the Supabase cookies and redirects.
export function SignOutButton({ className }: { className?: string }) {
  return (
    <form action={signOut}>
      <button
        type="submit"
        className={
          className ??
          "press type-label-sm text-muted [--press-scale:0.95] [--press-time:140ms] hover:text-text"
        }
      >
        Sign out
      </button>
    </form>
  );
}
