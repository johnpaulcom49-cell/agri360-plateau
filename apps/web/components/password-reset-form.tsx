"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, Card, Field, Input } from "@/components/ui";
import { apiFetch, ApiError } from "@/lib/api";

export function PasswordResetForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tokenHash = searchParams.get("token_hash") ?? undefined;
  const [accessToken, setAccessToken] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [updated, setUpdated] = useState(false);

  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const token = fragment.get("access_token");
    if (token) {
      window.setTimeout(() => setAccessToken(token), 0);
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);
    const form = new FormData(event.currentTarget);
    const newPassword = String(form.get("password") ?? "");
    if (newPassword !== form.get("confirmPassword")) {
      setError("The passwords do not match.");
      setPending(false);
      return;
    }
    try {
      await apiFetch("/v1/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({
          ...(tokenHash ? { recoveryToken: tokenHash } : { accessToken }),
          newPassword,
        }),
      });
      setUpdated(true);
      window.setTimeout(() => router.replace("/login"), 1500);
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : "The password could not be updated.");
    } finally {
      setPending(false);
    }
  }

  const hasRecoveryCredential = Boolean(tokenHash || accessToken);

  return (
    <main className="flex min-h-screen items-center justify-center bg-emerald-50/40 p-4">
      <Card className="w-full max-w-md">
        <h1 className="text-2xl font-semibold">Choose a new password</h1>
        <p className="mb-6 mt-2 text-sm text-zinc-600">Use at least 8 characters. Your reset link can only be used once.</p>
        {updated ? <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">Password updated. Redirecting to sign in…</p> : null}
        {!updated && !hasRecoveryCredential ? (
          <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">This reset link is incomplete or expired. Request a new link and open it on this device.</p>
        ) : null}
        {!updated && hasRecoveryCredential ? (
          <form onSubmit={submit} className="grid gap-4">
            <Field label="New password"><Input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required /></Field>
            <Field label="Confirm new password"><Input name="confirmPassword" type="password" autoComplete="new-password" minLength={8} maxLength={128} required /></Field>
            {error ? <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p> : null}
            <Button type="submit" disabled={pending}>{pending ? "Updating…" : "Update password"}</Button>
          </form>
        ) : null}
        <p className="mt-5 text-center text-sm text-zinc-500"><Link href="/login" className="font-medium text-emerald-700 hover:underline">Return to sign in</Link></p>
      </Card>
    </main>
  );
}
