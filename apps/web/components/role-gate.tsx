"use client";

import type { ReactNode } from "react";
import { ShieldAlert } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { LoadingState } from "@/components/ui";
import type { Role } from "@/lib/api";

export function RoleGate({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return <LoadingState />;
  if (!user || !roles.includes(user.role)) {
    return (
      <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-center">
        <ShieldAlert className="size-8 text-amber-600" />
        <p className="font-medium text-zinc-800">This area is not available for your role.</p>
        <p className="max-w-md text-sm text-zinc-500">Permissions are enforced by the API as well as the interface.</p>
      </div>
    );
  }
  return <>{children}</>;
}
