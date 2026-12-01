"use client";

import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Warehouse } from "lucide-react";
import { RoleGate } from "@/components/role-gate";
import { useToast } from "@/components/toast";
import { useAuth } from "@/lib/auth";
import { apiFetch, ApiError, queryString } from "@/lib/api";
import { Badge, Button, Card, DataTable, EmptyState, ErrorState, Field, Input, LoadingState, Modal, PageHeader, Pagination, Select, Textarea } from "@/components/ui";
import { MapsPanel } from "@/components/maps-panel";

interface Facility { id: string; name: string; facility_type: string; address_text: string; lga: string; latitude: number | null; longitude: number | null; capacity_total: number; capacity_unit: string; status: string; verification_status: string }
interface Reservation { id: string; facility_id: string; requested_capacity: number; requested_from: string; requested_to: string; status: string }
interface Availability { id: string; facility_id: string; available_from: string; available_to: string; capacity_available: number; status: string }

function StorageWorkspace() {
  const { user } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [reserveOpen, setReserveOpen] = useState(false);
  const [availabilityOpen, setAvailabilityOpen] = useState(false);
  const [selectedFacility, setSelectedFacility] = useState<Facility | null>(null);

  const facilities = useQuery({ queryKey: ["storage-facilities", page], queryFn: async () => apiFetch<Facility[]>(`/v1/storage/facilities${queryString({ page, pageSize: 12 })}`) });
  const ownFacilities = useQuery({ queryKey: ["my-storage-facilities"], queryFn: async () => apiFetch<Facility[]>("/v1/storage/facilities/mine?page=1&pageSize=50"), enabled: user?.role === "storage_manager" });
  const reservations = useQuery({ queryKey: ["storage-reservations"], queryFn: async () => (await apiFetch<Reservation[]>("/v1/storage/reservations?pageSize=50")).data, enabled: user?.role === "farmer" || user?.role === "storage_manager" });
  const availability = useQuery({ queryKey: ["storage-availability", selectedFacility?.id, user?.role], queryFn: async () => (await apiFetch<Availability[]>(`/v1/storage/facilities/${selectedFacility?.id}/availability${user?.role === "storage_manager" ? "/mine" : ""}`)).data, enabled: Boolean(selectedFacility) && (reserveOpen || availabilityOpen) });

  const registerFacility = useMutation({
    mutationFn: async (form: FormData) => apiFetch<Facility>("/v1/storage/facilities", { method: "POST", body: JSON.stringify({
      name: form.get("name"), facilityType: form.get("facilityType"), addressText: form.get("addressText"), lga: form.get("lga"), state: "Plateau",
      latitude: Number(form.get("latitude")), longitude: Number(form.get("longitude")), capacityTotal: Number(form.get("capacityTotal")), capacityUnit: form.get("capacityUnit"), amenities: [], photoPaths: [],
    }) }),
    onSuccess: async () => { setRegisterOpen(false); notify("Facility submitted for verification.", "success"); await queryClient.invalidateQueries({ queryKey: ["storage-facilities"] }); },
    onError: (error) => notify(error instanceof ApiError ? error.message : "Could not register facility.", "error"),
  });
  const reserve = useMutation({
    mutationFn: async (form: FormData) => apiFetch<Reservation>("/v1/storage/reservations", { method: "POST", body: JSON.stringify({
      facilityId: selectedFacility?.id, availabilityId: form.get("availabilityId"), requestedCapacity: Number(form.get("requestedCapacity")),
      requestedFrom: form.get("requestedFrom"), requestedTo: form.get("requestedTo"), notes: form.get("notes") || undefined,
    }) }),
    onSuccess: async () => { setReserveOpen(false); setSelectedFacility(null); notify("Reservation requested.", "success"); await queryClient.invalidateQueries({ queryKey: ["storage-reservations"] }); },
    onError: (error) => notify(error instanceof ApiError ? error.message : "Could not submit reservation.", "error"),
  });
  const addAvailability = useMutation({
    mutationFn: async (form: FormData) => apiFetch<Availability>(`/v1/storage/facilities/${selectedFacility?.id}/availability`, {
      method: "POST",
      body: JSON.stringify({
        availableFrom: form.get("availableFrom"),
        availableTo: form.get("availableTo"),
        capacityAvailable: Number(form.get("capacityAvailable")),
        status: form.get("status"),
      }),
    }),
    onSuccess: async () => {
      setAvailabilityOpen(false);
      setSelectedFacility(null);
      notify("Availability window saved.", "success");
      await queryClient.invalidateQueries({ queryKey: ["storage-availability"] });
    },
    onError: (error) => notify(error instanceof ApiError ? error.message : "Could not save availability.", "error"),
  });

  const submit = (mutation: { mutate: (variables: FormData) => void }, event: FormEvent<HTMLFormElement>) => { event.preventDefault(); mutation.mutate(new FormData(event.currentTarget)); };

  const visibleFacilities = user?.role === "storage_manager" ? ownFacilities.data?.data ?? [] : facilities.data?.data ?? [];

  return <>
    <PageHeader title="Storage Finder" description="View registered facilities and manage approved reservation requests."
      action={user?.role === "storage_manager" ? <Button onClick={() => setRegisterOpen(true)}><Warehouse className="size-4" /> Register facility</Button> : undefined} />
    <Card className="mb-6">
      <h2 className="mb-4 font-semibold">Registered facility map</h2>
      <MapsPanel
        emptyLabel="No registered facility coordinates"
        points={visibleFacilities.map((facility) => ({
          id: facility.id,
          name: facility.name,
          latitude: facility.latitude,
          longitude: facility.longitude,
          detail: `${facility.address_text} · ${facility.lga}`,
        }))}
      />
    </Card>
    {user?.role === "storage_manager" ? (
      <Card className="mb-6">
        <h2 className="mb-4 font-semibold">Your facilities</h2>
        {ownFacilities.isLoading ? <LoadingState /> : null}
        {ownFacilities.isError ? <ErrorState message="Your facilities could not be loaded." onRetry={() => ownFacilities.refetch()} /> : null}
        {ownFacilities.data?.data.length === 0 ? <EmptyState title="No facilities registered" description="New facilities remain private and inactive while they are reviewed." /> : null}
        {ownFacilities.data?.data.length ? (
          <DataTable headers={["Facility", "Location", "Verification", "Status", "Availability"]}>
            {ownFacilities.data.data.map((facility) => (
              <tr key={facility.id}>
                <td className="px-3 py-2.5">{facility.name}</td>
                <td className="px-3 py-2.5">{facility.lga}</td>
                <td className="px-3 py-2.5"><Badge tone={facility.verification_status === "approved" ? "success" : "warning"}>{facility.verification_status}</Badge></td>
                <td className="px-3 py-2.5"><Badge>{facility.status}</Badge></td>
                <td className="px-3 py-2.5">{facility.verification_status === "approved" && facility.status === "active" ? <Button variant="secondary" onClick={() => { setSelectedFacility(facility); setAvailabilityOpen(true); }}>Manage availability</Button> : <span className="text-xs text-zinc-500">Available after approval</span>}</td>
              </tr>
            ))}
          </DataTable>
        ) : null}
      </Card>
    ) : null}
    {facilities.isLoading ? <LoadingState /> : facilities.isError ? <ErrorState message="Facilities could not be loaded." onRetry={() => facilities.refetch()} /> : facilities.data?.data.length === 0 ? <EmptyState title="No registered active facilities" description="Only verified facilities with actual availability are displayed." /> : null}
    {facilities.data && facilities.data.data.length > 0 ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{facilities.data.data.map((facility) => <Card key={facility.id}><Badge tone="success">Verified</Badge><h2 className="mt-3 font-semibold">{facility.name}</h2><p className="mt-1 text-sm text-zinc-500">{facility.address_text}</p><p className="mt-2 text-sm">{Number(facility.capacity_total).toLocaleString()} {facility.capacity_unit} capacity</p>{user?.role === "farmer" ? <Button className="mt-4 w-full" onClick={() => { setSelectedFacility(facility); setReserveOpen(true); }}>Request storage</Button> : null}</Card>)}</div> : null}
    {facilities.data ? <Pagination page={page} totalPages={facilities.data.meta?.totalPages ?? 1} onChange={setPage} /> : null}
    {(user?.role === "farmer" || user?.role === "storage_manager") ? <Card className="mt-6"><h2 className="mb-4 font-semibold">Reservations</h2>{reservations.isLoading ? <LoadingState /> : reservations.data?.length ? <DataTable headers={["Facility", "Capacity", "Dates", "Status"]}>{reservations.data.map((item) => <tr key={item.id}><td className="px-3 py-2.5">{item.facility_id.slice(0, 8)}</td><td className="px-3 py-2.5">{item.requested_capacity}</td><td className="px-3 py-2.5">{item.requested_from} to {item.requested_to}</td><td className="px-3 py-2.5"><Badge>{item.status}</Badge></td></tr>)}</DataTable> : <EmptyState title="No reservations" />}</Card> : null}
    <Modal open={registerOpen} title="Register storage facility" onClose={() => setRegisterOpen(false)}>
      <form className="grid gap-3" onSubmit={(event) => submit(registerFacility, event)}>
        <Field label="Facility name"><Input name="name" required /></Field><Field label="Facility type"><Select name="facilityType" defaultValue="warehouse"><option value="warehouse">Warehouse</option><option value="silo">Silo</option><option value="cold_room">Cold room</option><option value="other">Other</option></Select></Field>
        <Field label="Address"><Textarea name="addressText" rows={2} required /></Field><Field label="LGA"><Input name="lga" required /></Field>
        <div className="grid gap-3 sm:grid-cols-2"><Field label="Latitude"><Input name="latitude" type="number" min="-90" max="90" step="0.000001" required /></Field><Field label="Longitude"><Input name="longitude" type="number" min="-180" max="180" step="0.000001" required /></Field></div>
        <div className="grid gap-3 sm:grid-cols-2"><Field label="Total capacity"><Input name="capacityTotal" type="number" min="0.001" step="0.001" required /></Field><Field label="Unit"><Select name="capacityUnit" defaultValue="kg"><option value="kg">kg</option><option value="tonne">tonne</option></Select></Field></div>
        <Button type="submit" disabled={registerFacility.isPending}>{registerFacility.isPending ? "Submitting…" : "Submit facility"}</Button>
      </form>
    </Modal>
    <Modal open={reserveOpen} title="Request storage" onClose={() => setReserveOpen(false)}>
      {selectedFacility ? <form className="grid gap-3" onSubmit={(event) => submit(reserve, event)}>
        <Field label="Available window"><Select name="availabilityId" required><option value="">Select window</option>{(availability.data ?? []).map((window) => <option key={window.id} value={window.id}>{window.available_from} to {window.available_to} · {window.capacity_available}</option>)}</Select></Field>
        <Field label="Requested capacity"><Input name="requestedCapacity" type="number" min="0.001" step="0.001" required /></Field>
        <div className="grid gap-3 sm:grid-cols-2"><Field label="From"><Input name="requestedFrom" type="date" required /></Field><Field label="To"><Input name="requestedTo" type="date" required /></Field></div>
        <Field label="Notes"><Textarea name="notes" rows={3} /></Field><Button type="submit" disabled={reserve.isPending}>{reserve.isPending ? "Submitting…" : "Submit request"}</Button>
      </form> : null}
    </Modal>
    <Modal open={availabilityOpen} title="Add availability window" onClose={() => { setAvailabilityOpen(false); setSelectedFacility(null); }}>
      {selectedFacility ? (
        <div className="grid gap-4">
          <p className="text-sm text-zinc-600">{selectedFacility.name}</p>
          {availability.isLoading ? <LoadingState label="Loading existing availability…" /> : null}
          {availability.isError ? <ErrorState message="Existing availability could not be loaded." onRetry={() => availability.refetch()} /> : null}
          {availability.data?.length ? <DataTable headers={["From", "To", "Capacity", "Status"]}>{availability.data.map((window) => <tr key={window.id}><td className="px-3 py-2.5">{window.available_from}</td><td className="px-3 py-2.5">{window.available_to}</td><td className="px-3 py-2.5">{window.capacity_available}</td><td className="px-3 py-2.5"><Badge>{window.status}</Badge></td></tr>)}</DataTable> : null}
          <form className="grid gap-3" onSubmit={(event) => submit(addAvailability, event)}>
            <div className="grid gap-3 sm:grid-cols-2"><Field label="Available from"><Input name="availableFrom" type="date" required /></Field><Field label="Available to"><Input name="availableTo" type="date" required /></Field></div>
            <Field label={`Available capacity (${selectedFacility.capacity_unit})`}><Input name="capacityAvailable" type="number" min="0" step="0.001" max={selectedFacility.capacity_total} required /></Field>
            <Field label="Status"><Select name="status" defaultValue="open"><option value="open">Open</option><option value="held">Held</option><option value="closed">Closed</option></Select></Field>
            <Button type="submit" disabled={addAvailability.isPending || availability.isError}>{addAvailability.isPending ? "Saving…" : "Save availability"}</Button>
          </form>
        </div>
      ) : null}
    </Modal>
  </>;
}

export default function StoragePage() { return <RoleGate roles={["farmer", "storage_manager", "government_admin"]}><StorageWorkspace /></RoleGate>; }
