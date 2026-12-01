type Row = Record<string, unknown>;
type AuthUser = { id: string; email: string; password: string };

const uuid = (): string => `00000000-0000-4000-8000-${Math.random().toString(16).slice(2, 10).padEnd(12, "0")}`;

class FakeQuery {
  private op: "select" | "insert" | "update" | "delete" = "select";
  private payload: unknown;
  private filters: Array<(row: Row) => boolean> = [];
  private orderBy?: { key: string; ascending: boolean };
  private rangeValue?: [number, number];
  private limitValue?: number;
  private countRequested = false;
  private headOnly = false;
  private returning = false;
  private singleMode: "none" | "single" | "maybe" = "none";

  constructor(
    private readonly db: Record<string, Row[]>,
    private readonly table: string,
    private readonly user?: { id: string; role: string },
  ) {
    if (user && user.role !== "government_admin") {
      if (table === "farms" || table === "harvests" || table === "farm_crops") {
        const owned = (db.farms ?? []).filter((row) => row.owner_id === user.id).map((row) => row.id);
        const key = table === "farms" ? "id" : "farm_id";
        this.filters.push((row) => owned.includes(String(row[key])));
      }
      if (table === "crop_diagnoses") {
        const expertIds = (db.expert_profiles ?? [])
          .filter((row) => row.profile_id === user.id)
          .map((row) => row.id);
        const assigned = (db.expert_cases ?? [])
          .filter((row) => expertIds.includes(String(row.expert_id)))
          .map((row) => row.diagnosis_id);
        this.filters.push((row) => row.farmer_id === user.id || assigned.includes(String(row.id)));
      }
      if (table === "expert_cases") {
        const expertIds = (db.expert_profiles ?? [])
          .filter((row) => row.profile_id === user.id)
          .map((row) => row.id);
        this.filters.push((row) => expertIds.includes(String(row.expert_id)));
      }
    }
  }

  select(_columns?: string, options?: { count?: string; head?: boolean }): this {
    if (this.op === "select") this.returning = true;
    if (options?.count) this.countRequested = true;
    this.headOnly = options?.head === true;
    return this;
  }

  insert(payload: unknown): this {
    this.op = "insert";
    this.payload = payload;
    return this;
  }

  update(payload: unknown): this {
    this.op = "update";
    this.payload = payload;
    return this;
  }

  delete(): this {
    this.op = "delete";
    return this;
  }

  eq(key: string, value: unknown): this {
    this.filters.push((row) => row[key] === value);
    return this;
  }

  is(key: string, value: unknown): this {
    this.filters.push((row) =>
      value === null ? row[key] === null || row[key] === undefined : row[key] === value,
    );
    return this;
  }

  ilike(key: string, pattern: string): this {
    const needle = pattern.replace(/%/g, "").toLowerCase();
    this.filters.push((row) => String(row[key] ?? "").toLowerCase().includes(needle));
    return this;
  }

  gte(key: string, value: unknown): this {
    this.filters.push((row) => String(row[key]) >= String(value));
    return this;
  }

  lte(key: string, value: unknown): this {
    this.filters.push((row) => String(row[key]) <= String(value));
    return this;
  }

  in(key: string, values: unknown[]): this {
    this.filters.push((row) => values.includes(row[key]));
    return this;
  }

  order(key: string, options?: { ascending?: boolean }): this {
    this.orderBy = { key, ascending: options?.ascending !== false };
    return this;
  }

  limit(value: number): this {
    this.limitValue = value;
    return this;
  }

  range(from: number, to: number): this {
    this.rangeValue = [from, to];
    return this;
  }

  single(): this {
    this.singleMode = "single";
    return this;
  }

  maybeSingle(): this {
    this.singleMode = "maybe";
    return this;
  }

  then<TResult1 = unknown, TResult2 = never>(
    onfulfilled?: ((value: unknown) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return Promise.resolve(this.execute()).then(onfulfilled, onrejected);
  }

  private matched(): Row[] {
    return (this.db[this.table] ?? []).filter((row) => this.filters.every((filter) => filter(row)));
  }

  private execute(): { data: unknown; error: unknown; count: number | null } {
    const rows = this.db[this.table] ?? (this.db[this.table] = []);
    let result: Row[];

    if (this.op === "insert") {
      const payload = this.payload;
      const now = new Date().toISOString();
      const inserted = (Array.isArray(payload) ? payload : [payload]).map((row) => ({
        ...(row as Row),
        id: (row as Row).id ?? uuid(),
        created_at: (row as Row).created_at ?? now,
        updated_at: (row as Row).updated_at ?? now,
      })) as Row[];
      rows.push(...inserted);
      result = inserted;
    } else {
      const matched = this.matched();
      if (this.op === "update") {
        const payload = (this.payload ?? {}) as Row;
        for (const row of matched) Object.assign(row, payload);
        result = matched;
      } else if (this.op === "delete") {
        const ids = new Set(matched);
        this.db[this.table] = rows.filter((row) => !ids.has(row));
        result = matched;
      } else {
        result = [...matched];
      }
    }

    const total = this.countRequested ? result.length : null;
    if (this.orderBy) {
      const { key, ascending } = this.orderBy;
      result.sort((a, b) => {
        const left = String(a[key] ?? "");
        const right = String(b[key] ?? "");
        return ascending ? left.localeCompare(right) : right.localeCompare(left);
      });
    }
    if (this.rangeValue) result = result.slice(this.rangeValue[0], this.rangeValue[1] + 1);
    if (this.limitValue !== undefined) result = result.slice(0, this.limitValue);

    let data: unknown = this.headOnly ? null : result;
    let error: unknown = null;

    if (this.singleMode === "single") {
      if (result.length !== 1) {
        data = null;
        error = { code: "PGRST116", message: "Expected one row" };
      } else {
        data = result[0];
      }
    } else if (this.singleMode === "maybe") {
      data = result[0] ?? null;
      if (result.length > 1) error = { code: "PGRST116", message: "Expected at most one row" };
    }

    return { data, error, count: total };
  }
}

export class FakeSupabase {
  db: Record<string, Row[]> = {};
  sessions = new Map<string, string>();
  private counter = 0;

  auth = {
    signUp: async (input: { email: string; password: string; options?: { data?: Row } }) => {
      const id = uuid();
      const user: AuthUser = { id, email: input.email, password: input.password };
      (this.db.users ??= []).push(user as unknown as Row);
      (this.db.profiles ??= []).push({
        id,
        role: "farmer",
        full_name: input.options?.data?.full_name ?? "",
        email: input.email,
        phone_e164: null,
        is_active: true,
        verification_status: "unverified",
      });
      return { data: { user: { id, email: input.email } }, error: null, session: null };
    },
    signInWithPassword: async (input: { email: string; password: string }) => {
      const user = (this.db.users ?? []).find(
        (row) => row.email === input.email && row.password === input.password,
      ) as AuthUser | undefined;
      if (!user) return { data: { user: null, session: null }, error: { code: "invalid_credentials" } };
      const token = `access-token-${++this.counter}`;
      this.sessions.set(token, user.id);
      return {
        data: {
          user: { id: user.id, email: user.email },
          session: { access_token: token, expires_at: Math.floor(Date.now() / 1000) + 3600 },
        },
        error: null,
      };
    },
    getUser: async (token: string) => {
      const id = this.sessions.get(token);
      if (!id) return { data: { user: null }, error: { message: "invalid token" } };
      return { data: { user: { id, email: (this.db.users ?? []).find((u) => u.id === id)?.email } }, error: null };
    },
    verifyOtp: async (_input: { token_hash: string; type: string }) => {
      return { data: { user: null, session: null }, error: { message: "not used in tests" } };
    },
    resetPasswordForEmail: async () => ({ data: {}, error: null }),
    admin: {
      signOut: async (token: string) => {
        this.sessions.delete(token);
        return { error: null };
      },
      updateUserById: async (id: string, patch: Row) => {
        const user = (this.db.users ?? []).find((row) => row.id === id);
        if (user) Object.assign(user, patch);
        return { data: { user }, error: null };
      },
    },
  };

  storage = {
    from: (_bucket: string) => ({
      createSignedUploadUrl: async (path: string) => ({
        data: { signedUrl: `https://example.invalid/upload/${path}`, token: "upload-token" },
        error: null,
      }),
      createSignedUrl: async (path: string) => ({
        data: { signedUrl: `https://example.invalid/read/${path}` },
        error: null,
      }),
      download: async (path: string) => ({
        data: new Blob([`fake image ${path}`], { type: "image/jpeg" }),
        error: null,
      }),
      upload: async (path: string, _body: unknown) => ({
        data: { path },
        error: null,
      }),
    }),
  };

  withToken(token: string): FakeSupabase {
    const id = this.sessions.get(token);
    const profile = (this.db.profiles ?? []).find((row) => row.id === id);
    const fake = Object.create(FakeSupabase.prototype) as FakeSupabase;
    fake.db = this.db;
    fake.sessions = this.sessions;
    fake.auth = this.auth;
    fake.storage = this.storage;
    Object.defineProperty(fake, "currentUser", {
      value: id ? { id, role: String(profile?.role ?? "farmer") } : undefined,
    });
    return fake;
  }

  get currentUser(): { id: string; role: string } | undefined {
    return undefined;
  }

  from(table: string): FakeQuery {
    return new FakeQuery(this.db, table, this.currentUser);
  }
}
