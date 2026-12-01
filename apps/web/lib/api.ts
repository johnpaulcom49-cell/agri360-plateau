export type Role =
  | "farmer"
  | "buyer"
  | "expert"
  | "logistics_provider"
  | "storage_manager"
  | "government_admin";

export interface SessionUser {
  id: string;
  role: Role;
  full_name: string;
  email: string;
  phone_e164: string | null;
  state: string | null;
  lga: string | null;
  verification_status: string;
  onboarding_completed: boolean;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: { page: number; pageSize: number; total: number; totalPages: number };
}

export interface ApiFailure {
  success: false;
  error: { code: string; message: string; details?: unknown };
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<ApiSuccess<T>> {
  const response = await fetch(`/api/proxy${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  const payload = (await response.json().catch(() => null)) as ApiSuccess<T> | ApiFailure | null;
  if (!response.ok || !payload?.success) {
    const error = payload && !payload.success ? payload.error : undefined;
    throw new ApiError(
      response.status,
      error?.code ?? "NETWORK_ERROR",
      error?.message ?? "The request could not be completed.",
      error?.details,
    );
  }
  return payload;
}

export async function uploadFile<T>(bucket: string, file: File): Promise<ApiSuccess<T>> {
  const form = new FormData();
  form.set("bucket", bucket);
  form.set("file", file);
  const response = await fetch("/api/proxy/v1/uploads", { method: "POST", body: form });
  const payload = (await response.json().catch(() => null)) as ApiSuccess<T> | ApiFailure | null;
  if (!response.ok || !payload?.success) {
    const error = payload && !payload.success ? payload.error : undefined;
    throw new ApiError(
      response.status,
      error?.code ?? "UPLOAD_FAILED",
      error?.message ?? "The file could not be uploaded.",
    );
  }
  return payload;
}

export function queryString(params: Record<string, string | number | boolean | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const result = search.toString();
  return result ? `?${result}` : "";
}
