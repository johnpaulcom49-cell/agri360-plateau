import type { Role, SessionUser } from "./api";

export const localDemoAuthEnabled =
  process.env.NODE_ENV === "development" && process.env.LOCAL_DEMO_AUTH === "true";
export const localDemoPassword = "demo-pass-123";
export const localDemoTokenPrefix = "agri360-local-demo:";

interface DemoAccount {
  user: SessionUser;
}

const demoAccounts: Record<string, DemoAccount> = {
  "farmer@demo.local": {
    user: {
      id: "demo-farmer",
      role: "farmer",
      full_name: "Demo Farmer",
      email: "farmer@demo.local",
      phone_e164: null,
      state: "Plateau",
      lga: "Jos North",
      verification_status: "unverified",
      onboarding_completed: true,
    },
  },
  "buyer@demo.local": {
    user: {
      id: "demo-buyer",
      role: "buyer",
      full_name: "Demo Buyer",
      email: "buyer@demo.local",
      phone_e164: null,
      state: "Plateau",
      lga: "Jos North",
      verification_status: "unverified",
      onboarding_completed: true,
    },
  },
  "expert@demo.local": {
    user: {
      id: "demo-expert",
      role: "expert",
      full_name: "Demo Expert",
      email: "expert@demo.local",
      phone_e164: null,
      state: "Plateau",
      lga: "Jos North",
      verification_status: "unverified",
      onboarding_completed: true,
    },
  },
  "logistics@demo.local": {
    user: {
      id: "demo-logistics-provider",
      role: "logistics_provider",
      full_name: "Demo Logistics Provider",
      email: "logistics@demo.local",
      phone_e164: null,
      state: "Plateau",
      lga: "Jos North",
      verification_status: "unverified",
      onboarding_completed: true,
    },
  },
  "storage@demo.local": {
    user: {
      id: "demo-storage-manager",
      role: "storage_manager",
      full_name: "Demo Storage Manager",
      email: "storage@demo.local",
      phone_e164: null,
      state: "Plateau",
      lga: "Jos North",
      verification_status: "unverified",
      onboarding_completed: true,
    },
  },
  "government@demo.local": {
    user: {
      id: "demo-government-admin",
      role: "government_admin",
      full_name: "Demo Government Official",
      email: "government@demo.local",
      phone_e164: null,
      state: "Plateau",
      lga: "Jos North",
      verification_status: "approved",
      onboarding_completed: true,
    },
  },
};

export function getDemoAccount(email: string): SessionUser | null {
  return demoAccounts[email.toLowerCase()]?.user ?? null;
}

export function getDemoUserFromToken(token: string | undefined): SessionUser | null {
  if (!localDemoAuthEnabled || !token?.startsWith(localDemoTokenPrefix)) return null;
  const role = token.slice(localDemoTokenPrefix.length) as Role;
  return Object.values(demoAccounts).find((account) => account.user.role === role)?.user ?? null;
}

export function isLocalDemoToken(token: string | undefined): boolean {
  return getDemoUserFromToken(token) !== null;
}
