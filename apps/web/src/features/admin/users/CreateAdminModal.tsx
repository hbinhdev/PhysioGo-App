"use client";

import { useState, type FormEvent } from "react";
import { createAdminAccount, formatErrorMessage } from "@/lib/adminApi";
import {
  Modal,
  inputClass,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/features/admin/ui";
import { PasswordInput } from "@/features/admin/AdminControls";
import { useToast } from "@/features/admin/ToastContext";

export function CreateAdminModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const { pushToast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim() || password.length < 12) {
      pushToast({
        variant: "warning",
        title: "Thông tin chưa hợp lệ",
        description: "Email bắt buộc và mật khẩu phải từ 12–128 ký tự.",
      });
      return;
    }
    setSubmitting(true);
    try {
      await createAdminAccount({ email: email.trim(), password });
      pushToast({
        variant: "success",
        title: "Đã tạo tài khoản Admin",
        description: email.trim(),
      });
      setEmail("");
      setPassword("");
      onClose();
      onCreated();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Tạo tài khoản Admin thất bại",
        description: formatErrorMessage(err),
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Tạo tài khoản Quản trị viên"
      description="Yêu cầu phiên đăng nhập đã xác thực OTP trong vòng 5 phút gần đây."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Email quản trị viên
          </label>
          <input
            type="email"
            required
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@physiogo.vn"
            className={inputClass}
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Mật khẩu (12–128 ký tự)
          </label>
          <PasswordInput
            required
            minLength={12}
            maxLength={128}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Nhập mật khẩu mạnh..."
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className={secondaryBtnClass}>
            Hủy
          </button>
          <button type="submit" disabled={submitting} className={primaryBtnClass}>
            {submitting ? "Đang tạo..." : "Tạo Admin"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
