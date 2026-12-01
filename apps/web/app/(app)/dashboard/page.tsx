"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Sprout } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { apiFetch } from "@/lib/api";
import { Card, ErrorState, LoadingState, PageHeader, StatCard } from "@/components/ui";

export default function DashboardPage() {
  const { user } = useAuth();
  const farms = useQuery({
    queryKey: ["farms", "summary"],
    queryFn: async () => apiFetch<unknown[]>("/v1/farms?pageSize=1"),
    enabled: user?.role === "farmer" || user?.role === "government_admin",
  });
  const harvests = useQuery({
    queryKey: ["harvests", "summary"],
    queryFn: async () => apiFetch<unknown[]>("/v1/harvests?pageSize=1"),
    enabled: user?.role === "farmer" || user?.role === "buyer" || user?.role === "government_admin",
  });

  return (
    <>
      <PageHeader
        title={`Welcome, ${user?.full_name ?? "farmer"}`}
        description="Your AGRI360 PLATEAU workspace. Statistics below are read from live platform records."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {farms.isEnabled ? (
          farms.isLoading ? <LoadingState /> : farms.isError ? <ErrorState message="Farm totals unavailable." /> : (
            <StatCard label="Registered farms" value={farms.data?.meta?.total ?? 0} />
          )
        ) : null}
        {harvests.isEnabled ? (
          harvests.isLoading ? <LoadingState /> : harvests.isError ? <ErrorState message="Harvest totals unavailable." /> : (
            <StatCard label="Harvest records" value={harvests.data?.meta?.total ?? 0} />
          )
        ) : null}
        <StatCard label="Account role" value={(user?.role ?? "").replaceAll("_", " ")} note="Permissions are enforced by the API." />
      </div>

      <Card className="mt-6">
        <div className="flex items-center gap-2">
          <Sprout className="size-5 text-emerald-700" />
          <h2 className="font-semibold text-zinc-900">Workspace</h2>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Link className="flex items-center justify-between rounded-xl border border-zinc-200 p-3 text-sm hover:bg-zinc-50" href="/farmdoctor">
            AI FarmDoctor <ArrowUpRight className="size-4" />
          </Link>
          <Link className="flex items-center justify-between rounded-xl border border-zinc-200 p-3 text-sm hover:bg-zinc-50" href="/harvests">
            Harvest management <ArrowUpRight className="size-4" />
          </Link>
          <Link className="flex items-center justify-between rounded-xl border border-zinc-200 p-3 text-sm hover:bg-zinc-50" href="/marketplace">
            Marketplace <ArrowUpRight className="size-4" />
          </Link>
        </div>
      </Card>
    </>
  );
}
