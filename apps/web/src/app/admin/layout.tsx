import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminShell } from "@/features/admin/AdminShell";

export const metadata: Metadata = {
  title: "Admin Console — PhysioGo",
  description: "Bảng điều khiển quản trị tài khoản, nhà cung cấp, lịch hẹn và nhật ký kiểm toán PhysioGo.",
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
