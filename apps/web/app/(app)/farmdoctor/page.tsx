"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Camera, ImagePlus, Send, Stethoscope, UserRoundCheck } from "lucide-react";
import { RoleGate } from "@/components/role-gate";
import { useToast } from "@/components/toast";
import { useAuth } from "@/lib/auth";
import { apiFetch, ApiError, queryString, uploadFile } from "@/lib/api";
import type { CropOption, DiagnosisAssessment, DiagnosisRecord } from "@/lib/types";
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  Modal,
  PageHeader,
  Pagination,
  Select,
  Textarea,
} from "@/components/ui";

const schema = z.object({
  cropId: z.string().uuid("Select a crop."),
  symptomsText: z.string().min(10, "Describe what you can see in at least 10 characters.").max(2000),
});

type Values = z.infer<typeof schema>;
interface UploadedImage {
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
}

const allowedMime = ["image/jpeg", "image/png", "image/webp"];

function Assessment({ assessment }: { assessment: DiagnosisAssessment }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-700">{assessment.summary}</p>
      <div className="flex flex-wrap gap-2">
        <Badge tone={assessment.imageQuality === "sufficient" ? "success" : "warning"}>
          {assessment.imageQuality === "sufficient" ? "Photo quality sufficient" : "Clearer photo requested"}
        </Badge>
        <Badge tone="info">Not a laboratory diagnosis</Badge>
      </div>
      {assessment.requestedClarifications.length > 0 ? (
        <div>
          <p className="text-sm font-medium text-zinc-800">Requested clarifications</p>
          <ul className="mt-1 list-disc pl-5 text-sm text-zinc-600">
            {assessment.requestedClarifications.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </div>
      ) : null}
      {assessment.possibleConditions.map((condition) => (
        <div key={condition.name} className="rounded-xl border border-zinc-200 p-3">
          <div className="flex items-center justify-between gap-3">
            <p className="font-medium text-zinc-900">{condition.name}</p>
            <Badge tone={condition.likelihood === "high" ? "danger" : condition.likelihood === "moderate" ? "warning" : "neutral"}>
              {condition.likelihood} likelihood
            </Badge>
          </div>
          <p className="mt-1 text-xs text-zinc-500">
            Confidence: {condition.confidence === null ? "not stated" : `${Math.round(condition.confidence * 100)}%`}
          </p>
          <div className="mt-2 grid gap-2 text-sm text-zinc-600 sm:grid-cols-2">
            <div><p className="font-medium">Visible observations</p><p>{condition.supportingObservations.join("; ") || "Not stated"}</p></div>
            <div><p className="font-medium">Possible causes</p><p>{condition.possibleCauses.join("; ") || "Not stated"}</p></div>
          </div>
          <div className="mt-2"><p className="font-medium text-zinc-800">Recommended actions</p><p className="text-sm text-zinc-600">{condition.recommendedActions.join("; ") || "Consult an expert"}</p></div>
          <p className="mt-2 text-xs italic text-zinc-500">{condition.uncertainty}</p>
        </div>
      ))}
      <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
        {assessment.disclaimers.map((item) => <p key={item}>• {item}</p>)}
      </div>
    </div>
  );
}

function FarmDoctorWorkspace() {
  const { user } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const previewUrls = useRef<string[]>([]);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<DiagnosisRecord | null>(null);

  const crops = useQuery({
    queryKey: ["crops"],
    queryFn: async () => (await apiFetch<CropOption[]>("/v1/crops")).data,
  });

  const diagnoses = useQuery({
    queryKey: ["diagnoses", page],
    queryFn: async () => apiFetch<DiagnosisRecord[]>(`/v1/diagnoses${queryString({ page, pageSize: 8 })}`),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  const createMutation = useMutation({
    mutationFn: async (values: Values) => {
      const uploaded: UploadedImage[] = [];
      for (const file of files) {
        const result = await uploadFile<UploadedImage>("diagnosis-images", file);
        uploaded.push(result.data);
      }
      return apiFetch<DiagnosisRecord>("/v1/diagnoses", {
        method: "POST",
        body: JSON.stringify({ ...values, images: uploaded }),
      });
    },
    onSuccess: async () => {
      notify("Diagnosis saved. Remember: this is an AI assessment, not a lab result.", "success");
      replaceSelectedFiles([]);
      reset();
      await queryClient.invalidateQueries({ queryKey: ["diagnoses"] });
    },
    onError: (error) => notify(error instanceof ApiError ? error.message : "Diagnosis failed.", "error"),
  });

  const escalateMutation = useMutation({
    mutationFn: async (id: string) =>
      apiFetch(`/v1/diagnoses/${id}/request-expert`, {
        method: "POST",
        body: JSON.stringify({ notes: "Farmer requested expert review." }),
      }),
    onSuccess: async () => {
      notify("Expert assistance requested.", "success");
      setSelected(null);
      await queryClient.invalidateQueries({ queryKey: ["diagnoses"] });
    },
    onError: (error) => notify(error instanceof Error ? error.message : "Request failed.", "error"),
  });

  const canCreate = user?.role === "farmer";
  const cropOptions = useMemo(() => crops.data ?? [], [crops.data]);

  function replaceSelectedFiles(nextFiles: File[]) {
    previewUrls.current.forEach((url) => URL.revokeObjectURL(url));
    const nextPreviews = nextFiles.map((file) => URL.createObjectURL(file));
    previewUrls.current = nextPreviews;
    setFiles(nextFiles);
    setPreviews(nextPreviews);
  }

  useEffect(() => () => {
    previewUrls.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const onSubmit = handleSubmit(async (values) => {
    if (files.length === 0) {
      notify("Add at least one crop photograph.", "error");
      return;
    }
    const invalid = files.find((file) => !allowedMime.includes(file.type) || file.size > 10485760);
    if (invalid) {
      notify("Images must be JPEG, PNG or WebP and 10 MB or smaller.", "error");
      return;
    }
    await createMutation.mutateAsync(values);
  });

  return (
    <>
      <PageHeader
        title="AI FarmDoctor"
        description="Indicative crop diagnosis from photographs. Always confirm with an agricultural expert before treatment."
      />

      {canCreate ? (
        <Card className="mb-6">
          <form onSubmit={onSubmit} className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-4">
              <Field label="Crop type" error={errors.cropId?.message}>
                <Select {...register("cropId")} disabled={crops.isLoading}>
                  <option value="">Select a crop</option>
                  {cropOptions.map((crop) => <option key={crop.id} value={crop.id}>{crop.name}</option>)}
                </Select>
              </Field>
              <Field label="What do you observe?" hint="Include leaf, stem, fruit and weather observations." error={errors.symptomsText?.message}>
                <Textarea rows={4} {...register("symptomsText")} />
              </Field>
            </div>
            <div className="space-y-3">
              <p className="text-sm font-medium text-zinc-800">Crop photographs</p>
              <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/40 p-6 text-center">
                <ImagePlus className="size-6 text-emerald-700" />
                <span className="text-sm text-zinc-700">Choose photos from your device</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  capture="environment"
                  className="text-xs"
                  onChange={(event) => {
                    const selectedFiles = Array.from(event.target.files ?? []);
                    if (selectedFiles.length > 4) {
                      notify("Choose up to four crop photographs.", "error");
                    }
                    replaceSelectedFiles(selectedFiles.slice(0, 4));
                    event.currentTarget.value = "";
                  }}
                />
              </label>
              <p className="inline-flex items-center gap-1 text-xs text-zinc-500">
                <Camera className="size-3.5" /> Mobile camera capture is available on supported devices.
              </p>
              {files.length > 0 ? (
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {files.map((file, index) => (
                    <li key={`${file.name}-${file.lastModified}-${index}`} className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
                      <Image src={previews[index]} alt={`Selected crop photo ${index + 1}: ${file.name}`} width={240} height={160} unoptimized className="h-24 w-full object-cover" />
                      <div className="p-2">
                        <p className="truncate text-xs text-zinc-600">{file.name}</p>
                        <p className="text-[11px] text-zinc-500">{(file.size / 1024).toFixed(0)} KB</p>
                        <Button type="button" variant="ghost" className="mt-1 px-2 py-1 text-xs text-rose-700" onClick={() => replaceSelectedFiles(files.filter((_, fileIndex) => fileIndex !== index))}>Remove</Button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : null}
              <Button type="submit" disabled={createMutation.isPending}>
                <Send className="size-4" />
                {createMutation.isPending ? "Analysing…" : "Analyse crop"}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      <Card>
        <div className="mb-4 flex items-center gap-2">
          <Stethoscope className="size-5 text-emerald-700" />
          <h2 className="font-semibold text-zinc-900">Diagnosis history</h2>
        </div>
        {diagnoses.isLoading ? <LoadingState /> : null}
        {diagnoses.isError ? (
          <ErrorState
            message={diagnoses.error instanceof Error ? diagnoses.error.message : "Could not load diagnoses."}
            onRetry={() => diagnoses.refetch()}
          />
        ) : null}
        {diagnoses.data && diagnoses.data.data.length === 0 ? (
          <EmptyState title="No diagnoses recorded" description="Upload a crop photograph to begin." />
        ) : null}
        {diagnoses.data && diagnoses.data.data.length > 0 ? (
          <>
            <DataTable headers={["Date", "Symptoms", "Status", "Lab confirmed", "Action"]}>
              {diagnoses.data.data.map((item) => (
                <tr key={item.id}>
                  <td className="px-3 py-2.5 text-zinc-500">{new Date(item.created_at).toLocaleDateString()}</td>
                  <td className="max-w-xs truncate px-3 py-2.5">{item.symptoms_text}</td>
                  <td className="px-3 py-2.5"><Badge tone={item.status === "escalated" ? "warning" : "success"}>{item.status}</Badge></td>
                  <td className="px-3 py-2.5">{item.is_lab_confirmed ? "Yes" : "No"}</td>
                  <td className="px-3 py-2.5"><Button variant="secondary" onClick={() => setSelected(item)}>View</Button></td>
                </tr>
              ))}
            </DataTable>
            <Pagination page={page} totalPages={diagnoses.data.meta?.totalPages ?? 1} onChange={setPage} />
          </>
        ) : null}
      </Card>

      <Modal open={Boolean(selected)} title="Diagnosis assessment" onClose={() => setSelected(null)}>
        {selected ? (
          <div className="space-y-4">
            <Assessment assessment={selected.ai_assessment} />
            {user?.role === "farmer" && selected.status !== "escalated" ? (
              <Button onClick={() => escalateMutation.mutate(selected.id)} disabled={escalateMutation.isPending}>
                <UserRoundCheck className="size-4" /> Request expert assistance
              </Button>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </>
  );
}

export default function FarmDoctorPage() {
  return (
    <RoleGate roles={["farmer", "expert", "government_admin"]}>
      <FarmDoctorWorkspace />
    </RoleGate>
  );
}
