import { Activity } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeProvider";
import { LoginForm } from "@/features/auth/LoginForm";

export default function LoginPage() {
  return (
    <div className="relative flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10 dark:bg-slate-950">
      <div className="fixed top-4 right-4">
        <ThemeToggle />
      </div>

      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-7">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white dark:bg-teal-500 dark:text-slate-950">
            <Activity className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="mt-3 text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            PhysioGo Admin
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Đăng nhập để truy cập trang quản trị
          </p>
        </div>

        <LoginForm />
      </div>
    </div>
  );
}
