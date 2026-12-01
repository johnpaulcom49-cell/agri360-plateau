import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const here = fileURLToPath(new URL(".", import.meta.url));
const migrationsDir = resolve(here, "../../supabase/migrations");

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is required. See apps/api/.env.example. Migrations are applied to Supabase Postgres directly.",
    );
  }

  const client = new pg.Client({ connectionString });
  await client.connect();

  try {
    await client.query(
      `create table if not exists public.schema_migrations (
         filename text primary key,
         applied_at timestamptz not null default now()
       )`,
    );

    const files = readdirSync(migrationsDir).filter((file) => file.endsWith(".sql")).sort();
    for (const file of files) {
      const already = await client.query(
        "select 1 from public.schema_migrations where filename = $1",
        [file],
      );
      if (already.rowCount) {
        console.log(`skip ${file}`);
        continue;
      }

      const sql = readFileSync(resolve(migrationsDir, file), "utf8");
      await client.query("begin");
      try {
        await client.query(sql);
        await client.query("insert into public.schema_migrations (filename) values ($1)", [file]);
        await client.query("commit");
        console.log(`applied ${file}`);
      } catch (error) {
        await client.query("rollback");
        throw new Error(`Migration ${file} failed: ${String(error)}`);
      }
    }
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
