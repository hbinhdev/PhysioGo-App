"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Building2,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { ThemeToggle } from "@/components/ThemeProvider";
import {
  getCurrentUser,
  logoutSession,
  refreshSession,
  type AuthUser,
} from "@/lib/authApi";
import { ToastProvider } from "@/features/admin/ToastContext";

interface NavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/admin", label: "Tổng quan", icon: LayoutDashboard, exact: true },
  { href: "/admin/users", label: "Tài khoản & Admin", icon: Users },
  { href: "/admin/providers", label: "Nhà cung cấp", icon: Building2 },
  { href: "/admin/bookings", label: "Lịch hẹn & Ca làm", icon: CalendarClock },
  { href: "/admin/audit-logs", label: "Nhật ký kiểm toán", icon: ShieldCheck },
];

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authState, setAuthState] = useState<"loading" | "ready">("loading");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    let active = true;
    async function verifyAdmin() {
      try {
        let me: AuthUser;
        try {
          me = await getCurrentUser();
        } catch {
          me = await refreshSession();
        }
        if (!active) return;
        if (me.role?.toUpperCase() === "ADMIN") {
          setUser(me);
          setAuthState("ready");
        } else {
          router.replace("/login");
        }
      } catch {
        if (!active) return;
        router.replace("/login");
      }
    }
    void verifyAdmin();
    return () => {
      active = false;
    };
  }, [router]);

  async function handleLogout() {
    try {
      await logoutSession();
    } catch {
      // Ignore logout network error and still redirect
    }
    router.replace("/login");
  }

  const currentNav =
    NAV_ITEMS.find((item) =>
      item.exact ? pathname === item.href : pathname.startsWith(item.href)
    ) ?? NAV_ITEMS[0];

  if (authState === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-slate-300 border-t-teal-700 dark:border-slate-700 dark:border-t-teal-400" />
          <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
            Đang kiểm tra phiên đăng nhập...
          </p>
        </div>
      </div>
    );
  }

  const sidebarContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col">
      <div className="flex h-15 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800">
        <Link
          href="/admin"
          onClick={() => isMobile && setMobileOpen(false)}
          className="flex items-center gap-2.5 overflow-hidden"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-white dark:bg-teal-500 dark:text-slate-950">
            <Activity className="h-4 w-4" aria-hidden="true" />
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                PhysioGo
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-teal-700 dark:text-teal-400">
                Admin Console
              </p>
            </div>
          )}
        </Link>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Đóng menu"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Mở rộng thanh điều hướng" : "Thu gọn thanh điều hướng"}
            className="hidden rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 lg:inline-flex cursor-pointer"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      <nav aria-label="Điều hướng quản trị" className="flex-1 space-y-1 p-3">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.exact
            ? pathname === item.href
            : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => isMobile && setMobileOpen(false)}
              title={collapsed && !isMobile ? item.label : undefined}
              className={`group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                active
                  ? "bg-teal-50 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100"
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  active
                    ? "text-teal-700 dark:text-teal-400"
                    : "text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300"
                }`}
                aria-hidden="true"
              />
              {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 p-3 dark:border-slate-800">
        {(!collapsed || isMobile) && user && (
          <div className="mb-2 rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
            <p className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
              {user.email}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Vai trò: {user.role}
            </p>
          </div>
        )}
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-rose-500/15 dark:hover:text-rose-300 dark:hover:border-rose-800 cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {(!collapsed || isMobile) && <span>Đăng xuất</span>}
        </button>
      </div>
    </div>
  );

  return (
    <ToastProvider>
      <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-50">
        {/* Desktop Sidebar */}
        <aside
          className={`hidden shrink-0 border-r border-slate-200 bg-white transition-[width] duration-150 dark:border-slate-800 dark:bg-slate-900 lg:block ${
            collapsed ? "w-18" : "w-62"
          }`}
        >
          <div className="sticky top-0 h-screen">{sidebarContent(false)}</div>
        </aside>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div
            className="fixed inset-0 z-50 flex bg-slate-950/60 backdrop-blur-xs lg:hidden"
            onClick={() => setMobileOpen(false)}
          >
            <div
              className="h-full w-68 bg-white shadow-xl dark:bg-slate-900"
              onClick={(e) => e.stopPropagation()}
            >
              {sidebarContent(true)}
            </div>
          </div>
        )}

        {/* Main column */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-15 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/90 sm:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Mở menu điều hướng"
                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden cursor-pointer"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-2 text-sm min-w-0">
                <span className="hidden text-slate-400 dark:text-slate-500 sm:inline">
                  Admin
                </span>
                <span className="hidden text-slate-300 dark:text-slate-700 sm:inline">
                  /
                </span>
                <span className="truncate font-semibold text-slate-900 dark:text-slate-100">
                  {currentNav.label}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <ThemeToggle />
              {user && (
                <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300 md:flex">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="max-w-44 truncate">{user.email}</span>
                </div>
              )}
            </div>
          </header>

          <main className="w-full flex-1 px-4 py-6 sm:px-6">
            {children}
          </main>
        </div>
      </div>
    </ToastProvider>
  );
}
