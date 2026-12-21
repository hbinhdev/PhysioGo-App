"use client";

import Link from "next/link";
import type { ReactNode } from "react";

interface AuthShellProps {
  activeTab: "login" | "register";
  title: string;
  subtitle: string;
  children: ReactNode;
}

const TRUST_HIGHLIGHTS = [
  {
    title: "Chuyên gia xác thực 100%",
    desc: "Kiểm duyệt CCCD và bằng cấp VLTL / chứng chỉ giãn cơ.",
  },
  {
    title: "Đặt lịch Tại nhà hoặc Tại phòng",
    desc: "Theo dõi di chuyển thời gian thực (Live GPS) & chat bảo mật.",
  },
  {
    title: "Sàng lọc y tế & Hồ sơ SOAP",
    desc: "Đánh giá vùng đau trước buổi tập và lưu tiến triển sau trị liệu.",
  },
];

export function AuthShell({
  activeTab,
  title,
  subtitle,
  children,
}: AuthShellProps) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50 via-slate-50 to-emerald-50/60 flex flex-col lg:flex-row">
      {/* Left Brand Panel (Desktop) */}
      <aside className="hidden lg:flex lg:w-[44%] xl:w-[42%] bg-teal-900 text-white p-10 xl:p-14 flex-col justify-between relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-80 h-80 rounded-full bg-teal-700/30 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-80 h-80 rounded-full bg-emerald-500/20 blur-3xl pointer-events-none" />

        <div className="relative z-10">
          <Link href="/" className="inline-flex items-center gap-3 group">
            <div className="w-10 h-10 rounded-xl bg-teal-500/20 border border-teal-400/40 flex items-center justify-center">
              <svg
                className="w-6 h-6 text-teal-300"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4.5 12.75l6 6 9-13.5"
                />
              </svg>
            </div>
            <div>
              <span className="text-xl font-bold tracking-tight block">
                PhysioGo
              </span>
              <span className="text-xs text-teal-200/80">
                Mobility • Rehab • Recovery
              </span>
            </div>
          </Link>

          <div className="mt-14">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-800/80 border border-teal-700 px-3 py-1 text-xs font-medium text-teal-200">
              Nền tảng độc lập • Không qua trung gian
            </span>
            <h2 className="mt-4 text-3xl xl:text-4xl font-bold leading-tight tracking-tight">
              Chăm sóc cơ xương khớp chuẩn y khoa, ngay tại nhà bạn.
            </h2>
            <p className="mt-4 text-teal-100/80 text-sm xl:text-base leading-relaxed">
              Kết nối trực tiếp với chuyên viên Giãn cơ thể thao, Vật lý trị
              liệu & Nắn chỉnh xương khớp đã qua thẩm định.
            </p>
          </div>

          <ul className="mt-10 space-y-5">
            {TRUST_HIGHLIGHTS.map((item) => (
              <li key={item.title} className="flex items-start gap-3.5">
                <span className="mt-0.5 flex-shrink-0 w-6 h-6 rounded-full bg-teal-500/20 border border-teal-400/30 flex items-center justify-center text-teal-300">
                  <svg
                    className="w-3.5 h-3.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2.5}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">
                    {item.title}
                  </p>
                  <p className="text-xs text-teal-200/75 mt-0.5 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative z-10 pt-8 border-t border-teal-800/80 flex items-center justify-between text-xs text-teal-200/70">
          <span>PhysioGo Standalone MVP v2.0</span>
          <span>Hỗ trợ 24/7 • SOS khẩn cấp</span>
        </div>
      </aside>

      {/* Right Form Container */}
      <main className="flex-1 flex flex-col items-center justify-center px-4 py-6 sm:px-6 lg:px-10">
        {/* Mobile Header */}
        <div className="w-full max-w-md flex items-center justify-between mb-6 lg:hidden">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-700 flex items-center justify-center shadow-sm">
              <svg
                className="w-5 h-5 text-white"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4.5 12.75l6 6 9-13.5"
                />
              </svg>
            </div>
            <div>
              <span className="text-lg font-bold text-slate-900 block leading-none">
                PhysioGo
              </span>
              <span className="text-[11px] text-slate-500">
                VLTL & Giãn cơ tại nhà
              </span>
            </div>
          </Link>
          <Link
            href="/"
            className="text-xs font-medium text-teal-700 hover:text-teal-800 px-3 py-1.5 rounded-full bg-teal-50 border border-teal-200/70"
          >
            Xem chuyên gia
          </Link>
        </div>

        {/* Auth Card */}
        <div className="w-full max-w-md bg-white rounded-2xl shadow-xl shadow-slate-200/70 border border-slate-200/80 p-6 sm:p-8">
          {/* Tab Switcher */}
          <div
            role="tablist"
            aria-label="Chuyển đổi đăng nhập và đăng ký"
            className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl mb-6"
          >
            <Link
              href="/login"
              role="tab"
              aria-selected={activeTab === "login"}
              className={`text-center py-2.5 text-sm font-semibold rounded-lg transition-all ${
                activeTab === "login"
                  ? "bg-white text-teal-800 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Đăng nhập
            </Link>
            <Link
              href="/register"
              role="tab"
              aria-selected={activeTab === "register"}
              className={`text-center py-2.5 text-sm font-semibold rounded-lg transition-all ${
                activeTab === "register"
                  ? "bg-white text-teal-800 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Đăng ký
            </Link>
          </div>

          <div className="mb-6">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              {title}
            </h1>
            <p className="mt-1.5 text-sm text-slate-500 leading-relaxed">
              {subtitle}
            </p>
          </div>

          {children}
        </div>

        <p className="mt-6 text-center text-xs text-slate-400 max-w-md">
          Bằng việc tiếp tục, bạn đồng ý với{" "}
          <span className="text-slate-600 underline decoration-slate-300 cursor-pointer">
            Điều khoản sử dụng
          </span>{" "}
          và{" "}
          <span className="text-slate-600 underline decoration-slate-300 cursor-pointer">
            Chính sách bảo mật y tế
          </span>{" "}
          của PhysioGo.
        </p>
      </main>
    </div>
  );
}

