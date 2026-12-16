import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/login-form";
import { MonoLabel } from "@/components/ui/mono-label";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[420px] flex-col justify-center px-[20px] py-[48px]">
      <div className="flex flex-col gap-[8px]">
        <MonoLabel as="div" size="sm">
          Members
        </MonoLabel>
        <h1 className="type-display text-[40px] leading-[0.95] font-black">
          Sign in
        </h1>
        <p className="mt-[4px] text-[15px] text-muted">
          Enter your email and we&apos;ll send you a one-time sign-in link. No
          password needed.
        </p>
      </div>

      <div className="mt-[28px]">
        <LoginForm />
      </div>
    </div>
  );
}
