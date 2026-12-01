import type { Role } from "../config/constants.js";

export const rolePermissions: Record<Role, readonly string[]> = {
  farmer: [
    "farm:write", "crop:write", "harvest:write", "diagnosis:create",
    "listing:write", "enquiry:send", "order:participate", "storage:request",
    "transport:request", "assistant:use", "notification:read",
  ],
  buyer: ["listing:read", "enquiry:send", "order:participate", "assistant:use", "notification:read"],
  expert: [
    "case:read", "case:write", "knowledge:read", "diagnosis:review",
    "assistant:use", "notification:read",
  ],
  logistics_provider: [
    "provider:write", "vehicle:write", "transport:quote", "notification:read",
  ],
  storage_manager: [
    "facility:write", "availability:write", "reservation:decide", "notification:read",
  ],
  government_admin: [
    "government:read", "government:write", "verification:decide", "report:export",
    "announcement:write", "audit:read", "notification:read",
  ],
};

export function hasPermission(role: Role, permission: string): boolean {
  return rolePermissions[role].includes(permission);
}
