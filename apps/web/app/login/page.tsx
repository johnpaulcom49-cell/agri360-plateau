"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Activity } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useDemoMode } from "@/lib/use-demo-mode";
import { Button, Card, Field, Input } from "@/components/ui";

const schema = z.object({
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

type Values = z.infer<typeof schema>;

export default function LoginPage() {
  const { login } = useAuth();
  const demoMode = useDemoMode();
  const router = useRouter();
  const [formError, setFormError] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit(async (values) => {
    setFormError("");
    try {
      await login(values.email, values.password);
      router.push("/dashboard");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Login failed.");
    }
  });

  return (
    <main className="flex min-h-screen items-center justify-center bg-emerald-50/40 p-4">
      <Card className="w-full max-w-md">
        <div className="mb-6 flex items-center gap-2 text-emerald-800">
          <Activity className="size-6" />
          <span className="text-lg font-semibold">AGRI360 PLATEAU</span>
        </div>
        <h1 className="text-2xl font-semibold text-zinc-900">Sign in</h1>
        <p className="mb-6 mt-1 text-sm text-zinc-500">Access your role-based agricultural workspace.</p>
        {demoMode ? (
          <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <p className="font-semibold">Local demo mode — no real accounts or data.</p>
            <p className="mt-1">Sample emails: farmer@demo.local, buyer@demo.local, expert@demo.local, logistics@demo.local, storage@demo.local, government@demo.local</p>
            <p className="mt-1">Shared demo password: <code>demo-pass-123</code></p>
          </div>
        ) : null}

        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Field label="Email" error={errors.email?.message}>
            <Input type="email" autoComplete="email" {...register("email")} />
          </Field>
          <Field label="Password" error={errors.password?.message}>
            <Input type="password" autoComplete="current-password" {...register("password")} />
          </Field>
          {formError ? <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{formError}</p> : null}
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "Signing in…" : "Sign in"}
          </Button>
        </form>

        <p className="mt-4 text-center text-sm">
          <Link className="font-medium text-emerald-700 hover:underline" href="/forgot-password">Forgot your password?</Link>
        </p>
        <p className="mt-5 text-center text-sm text-zinc-500">
          New here? <Link className="font-medium text-emerald-700 hover:underline" href="/register">Create an account</Link>
        </p>
      </Card>
    </main>
  );
}
