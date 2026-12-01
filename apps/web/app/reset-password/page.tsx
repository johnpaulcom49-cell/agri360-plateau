import { Suspense } from "react";
import { PasswordResetForm } from "@/components/password-reset-form";

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<p className="p-6 text-center text-sm text-zinc-600">Loading password reset…</p>}>
      <PasswordResetForm />
    </Suspense>
  );
}
