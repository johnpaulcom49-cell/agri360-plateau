"use client";

import { FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RoleGate } from "@/components/role-gate";
import { useToast } from "@/components/toast";
import { useAuth } from "@/lib/auth";
import { ApiError, apiFetch } from "@/lib/api";
import { Badge, Button, Card, EmptyState, ErrorState, Field, LoadingState, PageHeader, Textarea } from "@/components/ui";

interface VerificationRequest {
  id: string;
  subject_type: string;
  status: string;
  review_notes: string | null;
  created_at: string;
  reviewed_at: string | null;
}

function VerificationWorkspace() {
  const { user } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const requests = useQuery({
    queryKey: ["verification-requests"],
    queryFn: async () => (await apiFetch<VerificationRequest[]>("/v1/auth/verification")).data,
  });
  const submitRequest = useMutation({
    mutationFn: async (notes: string) => apiFetch<VerificationRequest>("/v1/auth/verification", {
      method: "POST",
      body: JSON.stringify({ notes, documentPaths: [] }),
    }),
    onSuccess: async () => {
      notify("Verification request submitted.", "success");
      await queryClient.invalidateQueries({ queryKey: ["verification-requests"] });
      await queryClient.invalidateQueries({ queryKey: ["session"] });
    },
    onError: (error) => notify(error instanceof ApiError ? error.message : "Could not submit verification request.", "error"),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    submitRequest.mutate(String(form.get("notes") ?? ""));
  }

  const pendingRequest = requests.data?.some((item) => item.status === "pending" || item.status === "in_review");

  return (
    <>
      <PageHeader title="Account verification" description="Review your current status and submit a request for authorized review." />
      <Card className="mb-5">
        <p className="text-sm text-zinc-500">Account status</p>
        <div className="mt-2 flex items-center gap-3"><Badge tone={user?.verification_status === "approved" ? "success" : "warning"}>{user?.verification_status ?? "unknown"}</Badge></div>
        <p className="mt-3 text-sm leading-6 text-zinc-600">Verification is reviewed by an authorized administrator. Do not upload identity or government records until the operator publishes an approved, secure submission process.</p>
        {user?.verification_status !== "approved" && !pendingRequest ? (
          <form onSubmit={submit} className="mt-5 grid gap-3">
            <Field label="Request notes (optional)"><Textarea name="notes" maxLength={2000} rows={3} placeholder="Briefly explain the account or service you want reviewed." /></Field>
            <Button type="submit" disabled={submitRequest.isPending}>{submitRequest.isPending ? "Submitting…" : "Submit verification request"}</Button>
          </form>
        ) : null}
      </Card>
      <Card>
        <h2 className="mb-4 font-semibold">Request history</h2>
        {requests.isLoading ? <LoadingState /> : null}
        {requests.isError ? <ErrorState message="Verification history could not be loaded." onRetry={() => requests.refetch()} /> : null}
        {requests.data?.length === 0 ? <EmptyState title="No verification requests" /> : null}
        {requests.data?.length ? (
          <ul className="divide-y divide-zinc-100">
            {requests.data.map((item) => (
              <li key={item.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div><p className="text-sm font-medium capitalize">{item.subject_type.replaceAll("_", " ")}</p><p className="text-xs text-zinc-500">Submitted {new Date(item.created_at).toLocaleDateString()}</p>{item.review_notes ? <p className="mt-1 text-sm text-zinc-600">{item.review_notes}</p> : null}</div>
                <Badge tone={item.status === "approved" ? "success" : item.status === "rejected" ? "danger" : "warning"}>{item.status}</Badge>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>
    </>
  );
}

export default function VerificationPage() {
  return <RoleGate roles={["farmer", "buyer", "expert", "logistics_provider", "storage_manager"]}><VerificationWorkspace /></RoleGate>;
}
