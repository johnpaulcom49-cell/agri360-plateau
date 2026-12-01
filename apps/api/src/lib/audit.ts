import type { SupabaseClient } from "@supabase/supabase-js";
import type { AppLogger } from "./logger.js";

export interface AuditEntry {
  actorId?: string;
  actorRole?: string;
  action: string;
  entityType: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
}

export type AuditWriter = (entry: AuditEntry) => Promise<void>;

export function createAuditWriter(client: SupabaseClient, logger: AppLogger): AuditWriter {
  return async (entry) => {
    const { error } = await client.from("platform_activity_logs").insert({
      actor_id: entry.actorId ?? null,
      actor_role: entry.actorRole ?? null,
      action: entry.action,
      entity_type: entry.entityType,
      entity_id: entry.entityId ?? null,
      metadata: entry.metadata ?? {},
      ip_address: entry.ipAddress ?? null,
      user_agent: entry.userAgent ?? null,
    });
    if (error) {
      logger.error("audit_write_failed", { action: entry.action });
    }
  };
}
