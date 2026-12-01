"use client";

import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { PackagePlus, Search } from "lucide-react";
import { RoleGate } from "@/components/role-gate";
import { useToast } from "@/components/toast";
import { useAuth } from "@/lib/auth";
import { apiFetch, ApiError, queryString } from "@/lib/api";
import {
  Badge, Button, Card, DataTable, EmptyState, ErrorState, Field, Input, LoadingState,
  Modal, PageHeader, Pagination, Select, Textarea,
} from "@/components/ui";

interface Product {
  id: string; title: string; description: string | null; quantity_available: number;
  unit: "kg" | "tonne"; price_amount: number; location_lga: string; status: string;
}
interface Category { id: string; name: string }
interface Enquiry { id: string; product_id: string; message: string; quantity_requested: number | null; status: string; created_at: string }
interface Order { id: string; status: string; total_amount: number; currency: string; created_at: string }

function MarketplaceWorkspace() {
  const { user } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [lga, setLga] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [listingOpen, setListingOpen] = useState(false);
  const [enquiryProduct, setEnquiryProduct] = useState<Product | null>(null);

  const products = useQuery({
    queryKey: ["products", page, search, lga, categoryId, minPrice, maxPrice],
    queryFn: async () => apiFetch<Product[]>(`/v1/products${queryString({
      page, pageSize: 12, search, locationLga: lga, categoryId,
      minPrice: minPrice ? Number(minPrice) : undefined,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
    })}`),
  });
  const myListings = useQuery({
    queryKey: ["my-listings"],
    queryFn: async () => apiFetch<Product[]>(`/v1/products/mine${queryString({ page: 1, pageSize: 50 })}`),
    enabled: user?.role === "farmer",
  });
  const categories = useQuery({
    queryKey: ["marketplace-categories"],
    queryFn: async () => (await apiFetch<Category[]>("/v1/products/categories")).data,
  });
  const enquiries = useQuery({
    queryKey: ["enquiries"],
    queryFn: async () => (await apiFetch<Enquiry[]>("/v1/enquiries?pageSize=50")).data,
    enabled: user?.role === "farmer" || user?.role === "buyer",
  });
  const orders = useQuery({
    queryKey: ["orders"],
    queryFn: async () => (await apiFetch<Order[]>("/v1/orders?pageSize=50")).data,
    enabled: user?.role === "farmer" || user?.role === "buyer",
  });

  const createListing = useMutation({
    mutationFn: async (form: FormData) => apiFetch<Product>("/v1/products", {
      method: "POST",
      body: JSON.stringify({
        title: form.get("title"), description: form.get("description") || undefined,
        categoryId: form.get("categoryId") || undefined, quantityAvailable: Number(form.get("quantity")),
        unit: form.get("unit"), priceAmount: Number(form.get("price")),
        locationLga: form.get("locationLga"), photoPaths: [],
      }),
    }),
    onSuccess: async () => { setListingOpen(false); notify("Listing saved as a draft. Publish it from Your listings when ready.", "success"); await queryClient.invalidateQueries({ queryKey: ["my-listings"] }); },
    onError: (error) => notify(error instanceof ApiError ? error.message : "Could not publish listing.", "error"),
  });
  const updateListing = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) =>
      apiFetch<Product>(`/v1/products/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }),
    onSuccess: async () => {
      notify("Listing status updated.", "success");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["my-listings"] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
      ]);
    },
    onError: (error) => notify(error instanceof ApiError ? error.message : "Listing update failed.", "error"),
  });
  const submitEnquiry = useMutation({
    mutationFn: async (form: FormData) => apiFetch<Enquiry>("/v1/enquiries", {
      method: "POST",
      body: JSON.stringify({ productId: enquiryProduct?.id, message: form.get("message"), quantityRequested: form.get("quantity") ? Number(form.get("quantity")) : undefined }),
    }),
    onSuccess: async () => { setEnquiryProduct(null); notify("Enquiry sent.", "success"); await queryClient.invalidateQueries({ queryKey: ["enquiries"] }); },
    onError: (error) => notify(error instanceof ApiError ? error.message : "Could not send enquiry.", "error"),
  });

  const submit = (mutation: { mutate: (variables: FormData) => void }, event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); mutation.mutate(new FormData(event.currentTarget));
  };

  return (
    <>
      <PageHeader title="SmartFarm Marketplace" description="Browse registered products or manage your listings, enquiries and orders."
        action={user?.role === "farmer" ? <Button onClick={() => setListingOpen(true)}><PackagePlus className="size-4" /> Add listing</Button> : undefined} />
      <Card className="mb-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <Field label="Search"><Input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Product name" /></Field>
          <Field label="Location"><Input value={lga} onChange={(event) => { setLga(event.target.value); setPage(1); }} placeholder="Plateau LGA" /></Field>
          <Field label="Category"><Select value={categoryId} onChange={(event) => { setCategoryId(event.target.value); setPage(1); }}><option value="">All categories</option>{(categories.data ?? []).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</Select></Field>
          <Field label="Minimum price (NGN)"><Input value={minPrice} onChange={(event) => { setMinPrice(event.target.value); setPage(1); }} type="number" min="0" step="0.01" /></Field>
          <Field label="Maximum price (NGN)"><Input value={maxPrice} onChange={(event) => { setMaxPrice(event.target.value); setPage(1); }} type="number" min="0" step="0.01" /></Field>
          <div className="flex items-end"><Button variant="secondary" onClick={() => products.refetch()}><Search className="size-4" /> Search</Button></div>
        </div>
      </Card>
      {products.isLoading ? <LoadingState /> : null}
      {products.isError ? <ErrorState message="Products could not be loaded." onRetry={() => products.refetch()} /> : null}
      {products.data?.data.length === 0 ? <EmptyState title="No active listings" description="Registered active marketplace products will appear here." /> : null}
      {products.data && products.data.data.length > 0 ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {products.data.data.map((product) => (
              <Card key={product.id}>
                <Badge tone="success">Active</Badge>
                <h2 className="mt-3 font-semibold text-zinc-900">{product.title}</h2>
                <p className="mt-1 min-h-10 text-sm text-zinc-500">{product.description || "No description provided."}</p>
                <p className="mt-3 font-medium text-zinc-900">NGN {Number(product.price_amount).toLocaleString()} / {product.unit}</p>
                <p className="text-xs text-zinc-500">{Number(product.quantity_available).toLocaleString()} {product.unit} · {product.location_lga}</p>
                {user?.role === "buyer" && user.verification_status === "approved" ? <Button className="mt-4 w-full" onClick={() => setEnquiryProduct(product)}>Enquire</Button> : null}
              </Card>
            ))}
          </div>
          <Pagination page={page} totalPages={products.data.meta?.totalPages ?? 1} onChange={setPage} />
        </>
      ) : null}
      {user?.role === "buyer" && user.verification_status !== "approved" ? (
        <Card className="mt-6 border-amber-200 bg-amber-50/50">
          <p className="font-medium text-amber-950">Account verification required</p>
          <p className="mt-1 text-sm text-amber-900">Your account must be approved before you can send enquiries to farmers.</p>
          <Link href="/verification" className="mt-3 inline-flex text-sm font-semibold text-emerald-800 underline">Submit or check verification request</Link>
        </Card>
      ) : null}
      {user?.role === "farmer" ? (
        <Card className="mt-6">
          <h2 className="mb-4 font-semibold">Your listings</h2>
          {myListings.isLoading ? <LoadingState /> : null}
          {myListings.isError ? <ErrorState message="Your listings could not be loaded." onRetry={() => myListings.refetch()} /> : null}
          {myListings.data?.data.length === 0 ? <EmptyState title="No listings yet" description="Create a product listing to start as a draft." /> : null}
          {myListings.data?.data.length ? (
            <DataTable headers={["Product", "Quantity", "Price", "Status", "Action"]}>
              {myListings.data.data.map((listing) => (
                <tr key={listing.id}>
                  <td className="px-3 py-2.5">{listing.title}</td>
                  <td className="px-3 py-2.5">{listing.quantity_available} {listing.unit}</td>
                  <td className="px-3 py-2.5">NGN {Number(listing.price_amount).toLocaleString()}</td>
                  <td className="px-3 py-2.5"><Badge>{listing.status}</Badge></td>
                  <td className="px-3 py-2.5">
                    {listing.status === "draft" || listing.status === "paused" ? (
                      <Button variant="secondary" disabled={updateListing.isPending} onClick={() => updateListing.mutate({ id: listing.id, status: "active" })}>Publish</Button>
                    ) : listing.status === "active" ? (
                      <Button variant="secondary" disabled={updateListing.isPending} onClick={() => updateListing.mutate({ id: listing.id, status: "paused" })}>Pause</Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </DataTable>
          ) : null}
        </Card>
      ) : null}
      {(user?.role === "farmer" || user?.role === "buyer") ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Card><h2 className="mb-4 font-semibold">Enquiries</h2>{enquiries.isLoading ? <LoadingState /> : enquiries.data?.length ? <DataTable headers={["Product", "Message", "Status"]}>{enquiries.data.map((item) => <tr key={item.id}><td className="px-3 py-2.5">{item.product_id}</td><td className="max-w-xs truncate px-3 py-2.5">{item.message}</td><td className="px-3 py-2.5"><Badge>{item.status}</Badge></td></tr>)}</DataTable> : <EmptyState title="No enquiries" />}</Card>
          <Card><h2 className="mb-4 font-semibold">Orders</h2>{orders.isLoading ? <LoadingState /> : orders.data?.length ? <DataTable headers={["Order", "Total", "Status"]}>{orders.data.map((item) => <tr key={item.id}><td className="px-3 py-2.5">{item.id.slice(0, 8)}</td><td className="px-3 py-2.5">{item.currency} {Number(item.total_amount).toLocaleString()}</td><td className="px-3 py-2.5"><Badge>{item.status}</Badge></td></tr>)}</DataTable> : <EmptyState title="No orders" />}</Card>
        </div>
      ) : null}

      <Modal open={listingOpen} title="Create product listing" onClose={() => setListingOpen(false)}>
        <form className="grid gap-3" onSubmit={(event) => submit(createListing, event)}>
          <Field label="Product name"><Input name="title" required minLength={3} /></Field>
          <Field label="Category"><Select name="categoryId"><option value="">Select category</option>{(categories.data ?? []).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</Select></Field>
          <div className="grid gap-3 sm:grid-cols-3"><Field label="Quantity"><Input name="quantity" type="number" min="0.001" step="0.001" required /></Field><Field label="Unit"><Select name="unit" defaultValue="kg"><option value="kg">kg</option><option value="tonne">tonne</option></Select></Field><Field label="Price (NGN)"><Input name="price" type="number" min="0" step="0.01" required /></Field></div>
          <Field label="Location (LGA)"><Input name="locationLga" required /></Field>
          <Field label="Description"><Textarea name="description" rows={4} /></Field>
          <Button type="submit" disabled={createListing.isPending}>{createListing.isPending ? "Saving…" : "Save draft"}</Button>
        </form>
      </Modal>
      <Modal open={Boolean(enquiryProduct)} title="Contact farmer" onClose={() => setEnquiryProduct(null)}>
        <form className="grid gap-3" onSubmit={(event) => submit(submitEnquiry, event)}>
          <Field label="Your message"><Textarea name="message" rows={4} required minLength={3} /></Field>
          <Field label="Quantity requested (optional)"><Input name="quantity" type="number" min="0.001" step="0.001" /></Field>
          <Button type="submit" disabled={submitEnquiry.isPending}>{submitEnquiry.isPending ? "Sending…" : "Send enquiry"}</Button>
        </form>
      </Modal>
    </>
  );
}

export default function MarketplacePage() {
  return <RoleGate roles={["farmer", "buyer", "government_admin"]}><MarketplaceWorkspace /></RoleGate>;
}
