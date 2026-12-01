"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { Bar, Doughnut, Line } from "react-chartjs-2";
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from "chart.js";
import { RoleGate } from "@/components/role-gate";
import { useToast } from "@/components/toast";
import { apiFetch, ApiError, queryString } from "@/lib/api";
import { Badge, Button, Card, DataTable, EmptyState, ErrorState, Field, Input, LoadingState, PageHeader, Pagination, Select, StatCard, Textarea } from "@/components/ui";

interface Overview { source: string; counts: Record<string, number> }
interface Verification { id: string; subject_type: string; status: string; justification: string | null; created_at: string }
interface Analytics {
  source: string;
  dateRange: { from: string | null; to: string | null };
  farmersOverTime: Record<string, number>;
  farmsByLga: Record<string, number>;
  cropDiagnoses: Record<string, number>;
  harvestRecords: Record<string, number>;
  harvestQuantity: number;
  marketplaceActivity: Record<string, number>;
  storageFacilities: Record<string, number>;
  transportationActivity: Record<string, number>;
  incompleteRecords: { unconfirmedDiagnoses: number; unverifiedStorage: number };
}

ChartJS.register(ArcElement, BarElement, CategoryScale, Legend, LinearScale, LineElement, PointElement, Tooltip);

function GovernmentWorkspace() {
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [resource, setResource] = useState("farms");
  const [page, setPage] = useState(1);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const overview = useQuery({ queryKey: ["government-overview"], queryFn: async () => (await apiFetch<Overview>("/v1/government/overview")).data });
  const analytics = useQuery({
    queryKey: ["government-analytics", from, to],
    queryFn: async () => (await apiFetch<Analytics>(`/v1/government/analytics${queryString({ from: from || undefined, to: to || undefined })}`)).data,
  });
  const verifications = useQuery({ queryKey: ["government-verifications", page], queryFn: async () => apiFetch<Verification[]>(`/v1/government/verifications${queryString({ page, pageSize: 10 })}`) });
  const records = useQuery({ queryKey: ["government-records", resource, page], queryFn: async () => apiFetch<Record<string, unknown>[]>(`/v1/government/${resource}${queryString({ page, pageSize: 10 })}`) });

  const decide = useMutation({
    mutationFn: async ({ id, decision, reason }: { id: string; decision: "approved" | "rejected"; reason: string }) =>
      apiFetch(`/v1/government/verifications/${id}/decision`, { method: "POST", body: JSON.stringify({ decision, reason }) }),
    onSuccess: async () => { notify("Verification decision saved.", "success"); await Promise.all([queryClient.invalidateQueries({ queryKey: ["government-verifications"] }), queryClient.invalidateQueries({ queryKey: ["government-overview"] })]); },
    onError: (error) => notify(error instanceof ApiError ? error.message : "Decision could not be saved.", "error"),
  });

  const exportCsv = () => {
    const rows = records.data?.data ?? [];
    if (!rows.length) { notify("No records to export.", "error"); return; }
    const keys = Object.keys(rows[0]).filter((key) => !key.includes("_at"));
    const csv = [keys.join(","), ...rows.map((row) => keys.map((key) => `"${String(row[key] ?? "").replaceAll('"', '""')}"`).join(","))].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `${resource}-records.csv`; anchor.click(); URL.revokeObjectURL(url);
  };

  const countLabels: Record<string, string> = { profiles: "Registered profiles", farms: "Registered farms", harvests: "Harvest records", cropDiagnoses: "Crop diagnosis reports", marketplaceProducts: "Marketplace listings", storageFacilities: "Storage facilities", verificationRequests: "Verification requests" };

  return <>
    <PageHeader title="Government Intelligence" description="Authorised, live platform records only. Private information is restricted." action={<Button variant="secondary" onClick={exportCsv}><Download className="size-4" /> Export CSV</Button>} />
    {overview.isLoading ? <LoadingState /> : overview.isError ? <ErrorState message="Overview could not be loaded." /> : overview.data ? <>
      <p className="mb-3 text-xs text-zinc-500">{overview.data.source}</p>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{Object.entries(overview.data.counts).map(([key, value]) => <StatCard key={key} label={countLabels[key] ?? key} value={value} />)}</div>
    </> : null}
    <Card className="mb-6">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-semibold">Live agricultural analytics</h2>
          <p className="text-xs text-zinc-500">Charts use authorised database records only.</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="From"><Input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></Field>
          <Field label="To"><Input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></Field>
        </div>
      </div>
      {analytics.isLoading ? <LoadingState /> : analytics.isError ? <ErrorState message="Analytics could not be loaded." /> : analytics.data ? (
        <>
          <p className="mb-4 text-xs text-zinc-500">{analytics.data.source}</p>
          {Object.values(analytics.data.farmsByLga).length === 0 &&
           Object.values(analytics.data.harvestRecords).length === 0 &&
           Object.values(analytics.data.cropDiagnoses).length === 0 ? (
            <EmptyState title="No records in this date range" description="Charts will appear when authorised records exist." />
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="p-4">
                <h3 className="mb-3 text-sm font-semibold">Farms by LGA</h3>
                <Bar
                  data={{
                    labels: Object.keys(analytics.data.farmsByLga),
                    datasets: [{ label: "Registered farms", data: Object.values(analytics.data.farmsByLga), backgroundColor: "#059669" }],
                  }}
                  options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }}
                  height={260}
                />
              </Card>
              <Card className="p-4">
                <h3 className="mb-3 text-sm font-semibold">Crop diagnosis reports</h3>
                <Doughnut
                  data={{
                    labels: Object.keys(analytics.data.cropDiagnoses),
                    datasets: [{ data: Object.values(analytics.data.cropDiagnoses), backgroundColor: ["#059669", "#f59e0b", "#ef4444", "#64748b"] }],
                  }}
                  options={{ responsive: true, maintainAspectRatio: false }}
                  height={260}
                />
              </Card>
              <Card className="p-4">
                <h3 className="mb-3 text-sm font-semibold">Harvest records over time</h3>
                <Line
                  data={{
                    labels: Object.keys(analytics.data.harvestRecords).sort(),
                    datasets: [{ label: "Harvest records", data: Object.keys(analytics.data.harvestRecords).sort().map((key) => analytics.data!.harvestRecords[key]), borderColor: "#0284c7", backgroundColor: "#e0f2fe", tension: 0.2 }],
                  }}
                  options={{ responsive: true, maintainAspectRatio: false }}
                  height={260}
                />
              </Card>
              <Card className="p-4">
                <h3 className="mb-3 text-sm font-semibold">Marketplace activity</h3>
                <Doughnut
                  data={{
                    labels: Object.keys(analytics.data.marketplaceActivity),
                    datasets: [{ data: Object.values(analytics.data.marketplaceActivity), backgroundColor: ["#059669", "#8b5cf6", "#f59e0b", "#64748b"] }],
                  }}
                  options={{ responsive: true, maintainAspectRatio: false }}
                  height={260}
                />
              </Card>
            </div>
          )}
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <StatCard label="Recorded harvest quantity" value={analytics.data.harvestQuantity} note="Sum of recorded quantities; units may differ." />
            <StatCard label="Unconfirmed diagnoses" value={analytics.data.incompleteRecords.unconfirmedDiagnoses} />
            <StatCard label="Unverified storage" value={analytics.data.incompleteRecords.unverifiedStorage} />
          </div>
        </>
      ) : null}
    </Card>
    <Card className="mb-6">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><h2 className="font-semibold">Platform records</h2><p className="text-xs text-zinc-500">Verified and unverified records remain clearly separated.</p></div><Field label="Resource"><Select value={resource} onChange={(event) => { setResource(event.target.value); setPage(1); }}><option value="farms">Farms</option><option value="harvests">Harvests</option><option value="diagnoses">Diagnoses</option><option value="storage">Storage</option><option value="marketplace">Marketplace</option></Select></Field></div>
      {records.isLoading ? <LoadingState /> : records.isError ? <ErrorState message="Records could not be loaded." /> : records.data?.data.length === 0 ? <EmptyState title="No records" /> : records.data ? <><DataTable headers={Object.keys(records.data.data[0] ?? {}).slice(0, 6).map((key) => key.replaceAll("_", " "))}>{records.data.data.map((row, index) => <tr key={String(row.id ?? index)}>{Object.keys(row).slice(0, 6).map((key) => <td key={key} className="max-w-xs truncate px-3 py-2.5">{typeof row[key] === "object" ? JSON.stringify(row[key]) : String(row[key] ?? "-")}</td>)}</tr>)}</DataTable><Pagination page={page} totalPages={records.data.meta?.totalPages ?? 1} onChange={setPage} /></> : null}
    </Card>
    <Card>
      <h2 className="mb-4 font-semibold">User verification queue</h2>
      {verifications.isLoading ? <LoadingState /> : verifications.isError ? <ErrorState message="Verification queue could not be loaded." /> : verifications.data?.data.length === 0 ? <EmptyState title="No verification requests" /> : verifications.data ? <><DataTable headers={["Subject", "Status", "Requested", "Decision"]}>{verifications.data.data.map((item) => <tr key={item.id}><td className="px-3 py-2.5">{item.subject_type.replaceAll("_", " ")}</td><td className="px-3 py-2.5"><Badge tone={item.status === "approved" ? "success" : item.status === "rejected" ? "danger" : "warning"}>{item.status}</Badge></td><td className="px-3 py-2.5">{new Date(item.created_at).toLocaleDateString()}</td><td className="px-3 py-2.5"><VerificationDecision item={item} onDecide={(decision, reason) => decide.mutate({ id: item.id, decision, reason })} pending={decide.isPending} /></td></tr>)}</DataTable><Pagination page={page} totalPages={verifications.data.meta?.totalPages ?? 1} onChange={setPage} /></> : null}
    </Card>
  </>;
}

function VerificationDecision({ item, onDecide, pending }: { item: Verification; onDecide: (decision: "approved" | "rejected", reason: string) => void; pending: boolean }) {
  const [reason, setReason] = useState("");
  if (item.status !== "pending") return <span className="text-xs text-zinc-400">Already decided</span>;
  return <div className="flex min-w-[18rem] items-end gap-2"><Field label="Reason" hint="Minimum 3 characters"><Textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={2} /></Field><Button variant="secondary" disabled={pending || reason.length < 3} onClick={() => onDecide("approved", reason)}>Approve</Button><Button variant="danger" disabled={pending || reason.length < 3} onClick={() => onDecide("rejected", reason)}>Reject</Button></div>;
}

export default function GovernmentPage() { return <RoleGate roles={["government_admin"]}><GovernmentWorkspace /></RoleGate>; }
