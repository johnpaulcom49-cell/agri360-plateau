"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { Button, Card, Field, Input } from "@/components/ui";
import { apiFetch, ApiError } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);
    const form = new FormData(event.currentTarget);
    try {
      await apiFetch("/v1/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: form.get("email") }),
      });
      setSubmitted(true);
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : "The request could not be completed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-emerald-50/40 p-4">
      <Card className="w-full max-w-md">
        <h1 className="text-2xl font-semibold">Reset your password</h1>
        <p className="mb-6 mt-2 text-sm text-zinc-600">Enter your account email. If an account exists, we will send a reset link.</p>
        {submitted ? (
          <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">If the account exists, a reset link has been sent. Check your inbox and spam folder.</p>
        ) : (
          <form onSubmit={submit} className="grid gap-4">
            <Field label="Email"><Input name="email" type="email" autoComplete="email" required /></Field>
            {error ? <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p> : null}
            <Button type="submit" disabled={pending}>{pending ? "Sending…" : "Send reset link"}</Button>
          </form>
        )}
        <p className="mt-5 text-center text-sm text-zinc-500"><Link href="/login" className="font-medium text-emerald-700 hover:underline">Return to sign in</Link></p>
      </Card>
    </main>
  );
}
