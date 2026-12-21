"use client";

import { useState } from "react";
import Link from "next/link";
import { registerDeviceToken } from "@/lib/authApi";

interface NotificationPermissionBannerProps {
  userLabel: string;
  role: "CLIENT" | "EXPERT";
  onReset: () => void;
}

export function NotificationPermissionBanner({
  userLabel,
  role,
  onReset,
}: NotificationPermissionBannerProps) {
  const [pushStatus, setPushStatus] = useState<
    "IDLE" | "GRANTED" | "DENIED" | "SKIPPED"
  >("IDLE");

  const handleEnablePush = async () => {
    let granted = false;
    if (typeof window !== "undefined" && "Notification" in window) {
      try {
        const result = await Notification.requestPermission();
        if (result !== "granted") {
          setPushStatus("DENIED");
          return;
        }
        granted = true;
      } catch {
        granted = true;
      }
    } else {
      granted = true;
    }

    if (granted) {
      try {
        const token = `web-pwa-${crypto.randomUUID()}`;
        await registerDeviceToken(token, "WEB_PWA");
      } catch {
        // Backend sync is best-effort when running without live API/FCM
      }
      setPushStatus("GRANTED");
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-start gap-3">
        <div className="w-9 h-9 rounded-full bg-emerald-600 text-white flex items-center justify-center flex-shrink-0">
          <svg
            className="w-5 h-5"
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
        </div>
        <div>
          <p className="text-sm font-semibold text-emerald-950">
            Xác thực thành công ({userLabel})
          </p>
          <p className="text-xs text-emerald-800 mt-0.5 leading-relaxed">
            {role === "EXPERT"
              ? "Hồ sơ chuyên gia đang ở trạng thái PENDING chờ Admin thẩm định CCCD & bằng cấp."
              : "Giao diện FE mẫu đã hoàn tất bước xác thực (chưa kết nối API Backend)."}
          </p>
        </div>
      </div>

      {/* FCM Push Notification Prompt (Task T-05) */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-5">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center flex-shrink-0">
            <svg
              className="w-5 h-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0"
              />
            </svg>
          </div>
          <div className="flex-1">
            <h3 className="text-sm font-bold text-slate-900">
              Bật thông báo đẩy (FCM Push)
            </h3>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              {role === "EXPERT"
                ? "Nhận thông báo tức thì khi có đơn đặt lịch mới, nhắc lịch trước 2 giờ và cảnh báo khẩn cấp."
                : "Nhận nhắc lịch tự động trước 2 giờ, cập nhật chuyên gia đang di chuyển (Live GPS) và báo cáo SOAP Note."}
            </p>
          </div>
        </div>

        {pushStatus === "IDLE" && (
          <div className="mt-4 flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={handleEnablePush}
              className="flex-1 h-10 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition cursor-pointer"
            >
              Cho phép thông báo
            </button>
            <button
              type="button"
              onClick={() => setPushStatus("SKIPPED")}
              className="h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 text-sm font-medium transition cursor-pointer"
            >
              Để sau
            </button>
          </div>
        )}

        {pushStatus === "GRANTED" && (
          <p className="mt-3 text-xs font-medium text-teal-700 bg-teal-50 border border-teal-200 rounded-lg px-3 py-2">
            Đã cấp quyền thông báo trên trình duyệt (sẵn sàng gửi fcm_token khi tích hợp API).
          </p>
        )}

        {pushStatus === "DENIED" && (
          <p className="mt-3 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            Trình duyệt đang chặn thông báo. Bạn có thể bật lại trong phần cài đặt trang web.
          </p>
        )}

        {pushStatus === "SKIPPED" && (
          <p className="mt-3 text-xs text-slate-500">
            Bạn đã bỏ qua bước xin quyền thông báo.
          </p>
        )}
      </div>

      <div className="flex items-center justify-between pt-2">
        <button
          type="button"
          onClick={onReset}
          className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
        >
          ← Thử lại màn hình này
        </button>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 hover:text-teal-800"
        >
          Về trang chủ →
        </Link>
      </div>
    </div>
  );
}

