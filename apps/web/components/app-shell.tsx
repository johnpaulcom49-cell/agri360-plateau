"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Bot,
  ChartNoAxesCombined,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Sprout,
  Store,
  Truck,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useDemoMode } from "@/lib/use-demo-mode";
import { Badge, Button, LoadingState } from "@/components/ui";
import type { Role } from "@/lib/api";

interface NavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles: Role[];
}

const allRoles: Role[] = ["farmer", "buyer", "expert", "logistics_provider", "storage_manager", "government_admin"];

const navItems: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: allRoles },
  { href: "/farmdoctor", label: "AI FarmDoctor", icon: HeartPulse, roles: ["farmer", "expert", "government_admin"] },
  { href: "/harvests", label: "Harvests", icon: Sprout, roles: ["farmer", "buyer", "government_admin"] },
  { href: "/marketplace", label: "Marketplace", icon: Store, roles: ["farmer", "buyer", "government_admin"] },
  { href: "/storage", label: "Storage", icon: Package, roles: ["farmer", "storage_manager", "government_admin"] },
  { href: "/logistics", label: "Logistics", icon: Truck, roles: ["farmer", "logistics_provider", "government_admin"] },
  { href: "/assistant", label: "AI Assistant", icon: Bot, roles: allRoles },
  { href: "/government", label: "Government", icon: ChartNoAxesCombined, roles: ["government_admin"] },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { user, isLoading, logout } = useAuth();
  const demoMode = useDemoMode();
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!isLoading && !user) router.replace("/login");
  }, [isLoading, user, router]);

  if (isLoading || !user) {
    return <LoadingState label="Preparing your workspace…" />;
  }

  const visible = navItems.filter((item) => item.roles.includes(user.role));

  const navLinks = (
    <nav className="flex flex-col gap-1">
      {visible.map((item) => {
        const Icon = item.icon;
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMenuOpen(false)}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
              active ? "bg-emerald-50 font-medium text-emerald-800" : "text-zinc-600 hover:bg-zinc-100"
            }`}
          >
            <Icon className="size-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-zinc-50 lg:grid lg:grid-cols-[16rem_1fr]">
      <aside className={`border-b border-zinc-200 bg-white p-4 lg:min-h-screen lg:border-b-0 lg:border-r ${menuOpen ? "block" : "hidden"} lg:block`}>
        <Link href="/dashboard" className="mb-6 flex items-center gap-2 px-2 text-lg font-semibold text-emerald-800">
          <Activity className="size-5" />
          AGRI360
        </Link>
        {navLinks}
      </aside>

      <div className="min-w-0">
        <header className="flex items-center justify-between border-b border-zinc-200 bg-white px-4 py-3">
          <button
            type="button"
            className="rounded-lg p-2 text-zinc-600 hover:bg-zinc-100 lg:hidden"
            aria-label="Toggle navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <Menu className="size-5" />
          </button>
          <div className="ml-auto flex items-center gap-3">
            <Badge tone="info">{user.role.replaceAll("_", " ")}</Badge>
            <span className="hidden text-sm text-zinc-600 sm:inline">{user.full_name}</span>
            <Button
              variant="ghost"
              onClick={async () => {
                await logout();
                router.replace("/login");
              }}
            >
              <LogOut className="size-4" />
              Logout
            </Button>
          </div>
        </header>
        {demoMode ? (
          <div className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-sm text-amber-900">
            Local demo session only — API data and account changes are disabled.
          </div>
        ) : null}
        <main className="mx-auto w-full max-w-7xl p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
