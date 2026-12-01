"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Card } from "@/components/ui";
import { ApiError, apiFetch } from "@/lib/api";

export function EmailVerification() {
  const searchParams = useSearchParams();
  const tokenHash = searchParams.get("token_hash") ?? undefined;
  const type = searchParams.get("type") ?? undefined;
  const [message, setMessage] = useState("Checking your verification link…");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = fragment.get("access_token");
    const requestBody = tokenHash
      ? { tokenHash, type: type === "email" || type === "email_change" ? type : "signup" }
      : accessToken
        ? { accessToken }
        : null;

    if (!requestBody) {
      Promise.resolve().then(() => {
        setMessage("This verification link is incomplete or expired. Use the original email link or contact the platform operator.");
        setFailed(true);
      });
      return;
    }

    if (accessToken) window.history.replaceState(null, "", window.location.pathname + window.location.search);
    apiFetch("/v1/auth/verify-email", { method: "POST", body: JSON.stringify(requestBody) })
      .then(() => setMessage("Your email address is verified. You can now sign in."))
      .catch((error: unknown) => {
        setMessage(error instanceof ApiError ? error.message : "The verification link could not be used.");
        setFailed(true);
      });
  }, [tokenHash, type]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-emerald-50/40 p-4">
      <Card className="w-full max-w-md">
        <h1 className="text-2xl font-semibold">Email verification</h1>
        <p role={failed ? "alert" : "status"} className={`mt-4 rounded-lg p-3 text-sm ${failed ? "bg-amber-50 text-amber-900" : "bg-emerald-50 text-emerald-900"}`}>{message}</p>
        <Link href="/login" className="mt-5 inline-flex font-medium text-emerald-700 hover:underline">Go to sign in</Link>
      </Card>
    </main>
  );
}
