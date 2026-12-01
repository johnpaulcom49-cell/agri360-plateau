"use client";

import { FormEvent, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Sprout } from "lucide-react";
import { RoleGate } from "@/components/role-gate";
import { useToast } from "@/components/toast";
import { useAuth } from "@/lib/auth";
import { apiFetch, ApiError, queryString } from "@/lib/api";
import type { CropOption, FarmCropRecord, FarmRecord, HarvestRecord } from "@/lib/types";
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingState,
  Modal,
  PageHeader,
  Pagination,
  Select,
  StatCard,
  Textarea,
} from "@/components/ui";

function HarvestWorkspace() {
  const { user } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [farmModal, setFarmModal] = useState(false);
  const [cropModal, setCropModal] = useState(false);
  const [harvestModal, setHarvestModal] = useState(false);
  const [selectedFarmId, setSelectedFarmId] = useState("");

  const farms = useQuery({
    queryKey: ["farms"],
    queryFn: async () => apiFetch<FarmRecord[]>(`/v1/farms${queryString({ pageSize: 100 })}`),
  });
  const crops = useQuery({
    queryKey: ["crop-options"],
    queryFn: async () => (await apiFetch<CropOption[]>("/v1/crops")).data,
  });
  const harvests = useQuery({
    queryKey: ["harvests", page],
    queryFn: async () => apiFetch<HarvestRecord[]>(`/v1/harvests${queryString({ page, pageSize: 10 })}`),
  });
  const farmCrops = useQuery({
    queryKey: ["farm-crops", selectedFarmId],
    queryFn: async () => (await apiFetch<FarmCropRecord[]>(`/v1/crops/farms/${selectedFarmId}/crops`)).data,
    enabled: Boolean(selectedFarmId),
  });

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["farms"] }),
      queryClient.invalidateQueries({ queryKey: ["harvests"] }),
      queryClient.invalidateQueries({ queryKey: ["farm-crops"] }),
    ]);
  };

  const createFarm = useMutation({
    mutationFn: async (form: FormData) =>
      apiFetch<FarmRecord>("/v1/farms", {
        method: "POST",
        body: JSON.stringify({
          name: form.get("name"),
          farmType: form.get("farmType"),
          sizeHectares: Number(form.get("sizeHectares")),
          ownershipType: form.get("ownershipType"),
          lga: form.get("lga"),
          state: form.get("state") || "Plateau",
        }),
      }),
    onSuccess: async () => {
      setFarmModal(false);
      notify("Farm registered.", "success");
      await invalidate();
    },
    onError: (error) => notify(error instanceof ApiError ? error.message : "Could not register the farm.", "error"),
  });

  const createFarmCrop = useMutation({
    mutationFn: async (form: FormData) =>
      apiFetch<FarmCropRecord>(`/v1/crops/farms/${selectedFarmId}/crops`, {
        method: "POST",
        body: JSON.stringify({
          cropId: form.get("cropId"),
          plantingDate: form.get("plantingDate") || undefined,
          expectedHarvestDate: form.get("expectedHarvestDate") || undefined,
          areaHectares: form.get("areaHectares") ? Number(form.get("areaHectares")) : undefined,
          status: form.get("status"),
          notes: form.get("notes") || undefined,
        }),
      }),
    onSuccess: async () => {
      setCropModal(false);
      notify("Crop registered on the farm.", "success");
      await invalidate();
    },
    onError: (error) => notify(error instanceof ApiError ? error.message : "Could not register the crop.", "error"),
  });

  const createHarvest = useMutation({
    mutationFn: async (form: FormData) =>
      apiFetch<HarvestRecord>("/v1/harvests", {
        method: "POST",
        body: JSON.stringify({
          farmId: form.get("farmId"),
          farmCropId: form.get("farmCropId") || undefined,
          harvestDate: form.get("harvestDate"),
          quantity: Number(form.get("quantity")),
          unit: form.get("unit"),
          observedCondition: form.get("observedCondition") || undefined,
          storageStatus: form.get("storageStatus"),
          notes: form.get("notes") || undefined,
        }),
      }),
    onSuccess: async () => {
      setHarvestModal(false);
      notify("Harvest record saved.", "success");
      await invalidate();
    },
    onError: (error) => notify(error instanceof ApiError ? error.message : "Could not save the harvest.", "error"),
  });

  const farmRows = farms.data?.data ?? [];
  const harvestRows = harvests.data?.data ?? [];
  const upcoming = useMemo(
    () => (farms.data?.data ?? []).flatMap((farm) => farm.farm_crops ?? []).filter((row) =>
      row.expected_harvest_date && row.status !== "harvested" && row.expected_harvest_date >= new Date().toISOString().slice(0, 10),
    ),
    [farms.data],
  );

  const submitForm = (mutation: { mutate: (variables: FormData) => void }, event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    mutation.mutate(new FormData(event.currentTarget));
  };

  return (
    <>
      <PageHeader
        title="Smart Harvest Management"
        description="Register farms and crops, plan harvest dates, and record completed harvests."
        action={
          user?.role === "farmer" ? (
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setFarmModal(true)}><Plus className="size-4" /> Farm</Button>
              <Button onClick={() => setHarvestModal(true)}><Sprout className="size-4" /> Record harvest</Button>
            </div>
          ) : undefined
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        {farms.isLoading ? <LoadingState /> : <StatCard label="Registered farms" value={farms.data?.meta?.total ?? farmRows.length} />}
        <StatCard label="Registered crops" value={farmRows.reduce((sum, farm) => sum + (farm.farm_crops?.length ?? 0), 0)} />
        <StatCard label="Upcoming harvests" value={upcoming.length} />
        {harvests.isLoading ? null : <StatCard label="Completed harvest records" value={harvests.data?.meta?.total ?? harvestRows.length} />}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
        <Card>
          <h2 className="mb-4 font-semibold text-zinc-900">Recent harvest records</h2>
          {harvests.isLoading ? <LoadingState /> : null}
          {harvests.isError ? <ErrorState message="Harvest records could not be loaded." onRetry={() => harvests.refetch()} /> : null}
          {!harvests.isLoading && harvestRows.length === 0 ? <EmptyState title="No harvest records" description="Record a completed harvest to begin." /> : null}
          {harvestRows.length > 0 ? (
            <>
              <DataTable headers={["Date", "Quantity", "Condition", "Storage", "Notes"]}>
                {harvestRows.map((item) => (
                  <tr key={item.id}>
                    <td className="px-3 py-2.5">{new Date(`${item.harvest_date}T00:00:00`).toLocaleDateString()}</td>
                    <td className="px-3 py-2.5">{item.quantity} {item.unit}</td>
                    <td className="px-3 py-2.5">{item.observed_condition ?? "Not recorded"}</td>
                    <td className="px-3 py-2.5"><Badge>{item.storage_status}</Badge></td>
                    <td className="max-w-xs truncate px-3 py-2.5">{item.notes ?? "-"}</td>
                  </tr>
                ))}
              </DataTable>
              <Pagination page={page} totalPages={harvests.data?.meta?.totalPages ?? 1} onChange={setPage} />
            </>
          ) : null}
        </Card>

        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold text-zinc-900">My farms</h2>
            {user?.role === "farmer" ? (
              <Button variant="ghost" onClick={() => setCropModal(true)} disabled={farmRows.length === 0}>
                <Plus className="size-4" /> Crop
              </Button>
            ) : null}
          </div>
          {farms.isLoading ? <LoadingState /> : null}
          {farmRows.length === 0 ? <EmptyState title="No farms" description="Register a farm to manage crops and harvests." /> : null}
          <div className="space-y-2">
            {farmRows.map((farm) => (
              <button
                type="button"
                key={farm.id}
                onClick={() => { setSelectedFarmId(farm.id); setCropModal(true); }}
                className="w-full rounded-xl border border-zinc-200 p-3 text-left hover:bg-zinc-50"
              >
                <p className="font-medium text-zinc-900">{farm.name}</p>
                <p className="mt-1 text-xs text-zinc-500">{farm.lga}, Plateau · {farm.size_hectares} ha</p>
              </button>
            ))}
          </div>
        </Card>
      </div>

      <Modal open={farmModal} title="Register farm" onClose={() => setFarmModal(false)}>
        <form className="grid gap-3" onSubmit={(event) => submitForm(createFarm, event)}>
          <Field label="Farm name"><Input name="name" required minLength={2} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Farm type"><Select name="farmType" defaultValue="crop"><option value="crop">Crop</option><option value="mixed">Mixed</option><option value="other">Other</option></Select></Field>
            <Field label="Ownership"><Select name="ownershipType" defaultValue="owned"><option value="owned">Owned</option><option value="leased">Leased</option><option value="sharecropped">Sharecropped</option><option value="other">Other</option></Select></Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Size (hectares)"><Input name="sizeHectares" type="number" min="0.001" step="0.001" required /></Field>
            <Field label="LGA"><Input name="lga" required /></Field>
          </div>
          <Input name="state" value="Plateau" readOnly />
          <Button type="submit" disabled={createFarm.isPending}>{createFarm.isPending ? "Saving…" : "Register farm"}</Button>
        </form>
      </Modal>

      <Modal open={cropModal} title="Register crop on farm" onClose={() => setCropModal(false)}>
        {farmRows.length === 0 ? <EmptyState title="Create a farm first" /> : (
          <form className="grid gap-3" onSubmit={(event) => submitForm(createFarmCrop, event)}>
            <Field label="Farm"><Select value={selectedFarmId} onChange={(event) => setSelectedFarmId(event.target.value)}>{farmRows.map((farm) => <option key={farm.id} value={farm.id}>{farm.name}</option>)}</Select></Field>
            <Field label="Crop"><Select name="cropId" required><option value="">Select crop</option>{(crops.data ?? []).map((crop) => <option key={crop.id} value={crop.id}>{crop.name}</option>)}</Select></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Planting date"><Input name="plantingDate" type="date" /></Field>
              <Field label="Expected harvest date"><Input name="expectedHarvestDate" type="date" /></Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Area (hectares)"><Input name="areaHectares" type="number" min="0.001" step="0.001" /></Field>
              <Field label="Status"><Select name="status" defaultValue="planned"><option value="planned">Planned</option><option value="growing">Growing</option><option value="harvested">Harvested</option><option value="failed">Failed</option></Select></Field>
            </div>
            <Field label="Notes"><Textarea name="notes" rows={3} /></Field>
            <Button type="submit" disabled={createFarmCrop.isPending || !selectedFarmId}>{createFarmCrop.isPending ? "Saving…" : "Register crop"}</Button>
          </form>
        )}
      </Modal>

      <Modal open={harvestModal} title="Record completed harvest" onClose={() => setHarvestModal(false)}>
        {farmRows.length === 0 ? <EmptyState title="Create a farm first" /> : (
          <form className="grid gap-3" onSubmit={(event) => submitForm(createHarvest, event)}>
            <Field label="Farm"><Select name="farmId" required onChange={(event) => setSelectedFarmId(event.target.value)}><option value="">Select farm</option>{farmRows.map((farm) => <option key={farm.id} value={farm.id}>{farm.name}</option>)}</Select></Field>
            <Field label="Farm crop (optional)"><Select name="farmCropId"><option value="">Not linked</option>{(farmCrops.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.crops?.name ?? "Crop"}</option>)}</Select></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Harvest date"><Input name="harvestDate" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} /></Field>
              <Field label="Quantity"><Input name="quantity" type="number" min="0.001" step="0.001" required /></Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Unit"><Select name="unit" defaultValue="kg"><option value="kg">kg</option><option value="tonne">tonne</option></Select></Field>
              <Field label="Condition"><Select name="observedCondition" defaultValue=""><option value="">Not recorded</option><option value="excellent">Excellent</option><option value="good">Good</option><option value="fair">Fair</option><option value="poor">Poor</option></Select></Field>
            </div>
            <Field label="Storage status"><Select name="storageStatus" defaultValue="unrecorded"><option value="unrecorded">Unrecorded</option><option value="stored">Stored</option><option value="sold">Sold</option><option value="transferred">Transferred</option><option value="other">Other</option></Select></Field>
            <Field label="Notes"><Textarea name="notes" rows={3} /></Field>
            <Button type="submit" disabled={createHarvest.isPending}>{createHarvest.isPending ? "Saving…" : "Save harvest"}</Button>
          </form>
        )}
      </Modal>
    </>
  );
}

export default function HarvestPage() {
  return (
    <RoleGate roles={["farmer", "buyer", "government_admin"]}>
      <HarvestWorkspace />
    </RoleGate>
  );
}
