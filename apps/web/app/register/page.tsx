"use client";

import { useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button, Card, Field, Input, Select } from "@/components/ui";
import { useDemoMode } from "@/lib/use-demo-mode";

const schema = z
  .object({
    fullName: z.string().min(2).max(120),
    email: z.string().email(),
    phone: z.string().regex(/^\+[1-9][0-9]{7,14}$/).optional().or(z.literal("")),
    password: z.string().min(8).max(128),
    role: z.enum(["farmer", "buyer", "expert", "logistics_provider", "storage_manager"]),
  })
  .strict();

type Values = z.infer<typeof schema>;

export default function RegisterPage() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const demoMode = useDemoMode();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit(async (values) => {
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...values,
          phone: values.phone || undefined,
        }),
      });
      const payload = (await response.json()) as {
        success: boolean;
        data?: { emailVerificationRequired?: boolean };
        error?: { message: string };
      };
      if (!response.ok || !payload.success) {
        setError(payload.error?.message ?? "Registration failed.");
        return;
      }
      setMessage(payload.data?.emailVerificationRequired
        ? "Account created. Check your email and verify your address before signing in."
        : "Account created. You can now sign in.");
    } catch {
      setError("The registration service could not be reached. Check your connection and try again.");
    }
  });

  return (
    <main className="flex min-h-screen items-center justify-center bg-emerald-50/40 p-4">
      <Card className="w-full max-w-lg">
        <h1 className="text-2xl font-semibold text-zinc-900">Create your account</h1>
        <p className="mb-6 mt-1 text-sm text-zinc-500">Government administrator access requires separate authorisation.</p>
        {demoMode ? (
          <p className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            Local demo mode does not create accounts. Use one of the sample accounts on the <Link className="font-medium underline" href="/login">sign-in page</Link>.
          </p>
        ) : null}

        <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2" noValidate>
          <Field label="Full name" error={errors.fullName?.message}>
            <Input {...register("fullName")} />
          </Field>
          <Field label="Email" error={errors.email?.message}>
            <Input type="email" {...register("email")} />
          </Field>
          <Field label="Phone (optional)" hint="Format: +2348012345678" error={errors.phone?.message}>
            <Input {...register("phone")} />
          </Field>
          <Field label="Role" error={errors.role?.message}>
            <Select {...register("role")}>
              <option value="farmer">Farmer</option>
              <option value="buyer">Buyer</option>
              <option value="expert">Agricultural expert</option>
              <option value="logistics_provider">Logistics provider</option>
              <option value="storage_manager">Storage manager</option>
            </Select>
          </Field>
          <Field label="Password" error={errors.password?.message} hint="At least 8 characters">
            <Input type="password" autoComplete="new-password" {...register("password")} />
          </Field>
          <div className="sm:col-span-2">
            <Button type="submit" className="w-full" disabled={isSubmitting || demoMode}>
              {isSubmitting ? "Creating account…" : "Create account"}
            </Button>
          </div>
          {error ? <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700 sm:col-span-2">{error}</p> : null}
          {message ? <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700 sm:col-span-2">{message}</p> : null}
        </form>

        <p className="mt-5 text-center text-sm text-zinc-500">
          Already registered? <Link className="font-medium text-emerald-700 hover:underline" href="/login">Sign in</Link>
        </p>
      </Card>
    </main>
  );
}
