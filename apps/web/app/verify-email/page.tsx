import { Suspense } from "react";
import { EmailVerification } from "@/components/email-verification";

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<p className="p-6 text-center text-sm text-zinc-600">Checking verification link…</p>}>
      <EmailVerification />
    </Suspense>
  );
}
