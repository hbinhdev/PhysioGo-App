"use client";

import { useState, type FormEvent } from "react";
import {
  createProviderAccount,
  createProviderProfile,
  formatErrorMessage,
  type SpecialtyRecord,
} from "@/lib/adminApi";
import {
  Modal,
  inputClass,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/features/admin/ui";
import { PasswordInput } from "@/features/admin/AdminControls";
import { useToast } from "@/features/admin/ToastContext";

export function CreateProviderModal({
  open,
  specialties,
  onClose,
  onCreated,
}: {
  open: boolean;
  specialties: SpecialtyRecord[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const { pushToast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [type, setType] = useState<"INDIVIDUAL" | "BUSINESS">("INDIVIDUAL");
  const [selectedSpecIds, setSelectedSpecIds] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  function toggleSpec(id: string) {
    setSelectedSpecIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (selectedSpecIds.length === 0) {
      pushToast({
        variant: "warning",
        title: "Chưa chọn chuyên khoa",
        description: "Cần chọn ít nhất 1 chuyên khoa cho nhà cung cấp.",
      });
      return;
    }
    setCreating(true);
    try {
      const accountRes = await createProviderAccount({
        email: email.trim(),
        password,
      });
      const userId =
        (accountRes.id as string | undefined) ||
        ((accountRes.data as Record<string, unknown> | undefined)?.id as
          | string
          | undefined) ||
        ((accountRes.user as Record<string, unknown> | undefined)?.id as
          | string
          | undefined);

      if (!userId) {
        throw new Error("Không nhận được userId sau khi tạo tài khoản PROVIDER.");
      }

      await createProviderProfile({
        userId,
        displayName: displayName.trim(),
        type,
        specialtyIds: selectedSpecIds,
      });

      pushToast({
        variant: "success",
        title: "Đã tạo tài khoản & hồ sơ nhà cung cấp",
        description: displayName.trim(),
      });
      setEmail("");
      setPassword("");
      setDisplayName("");
      setSelectedSpecIds([]);
      onClose();
      onCreated();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Tạo nhà cung cấp thất bại",
        description: formatErrorMessage(err),
      });
    } finally {
      setCreating(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Tạo nhà cung cấp mới"
      description="Tạo tài khoản PROVIDER và khởi tạo hồ sơ xét duyệt."
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Email tài khoản PROVIDER
          </label>
          <input
            type="email"
            required
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="provider@clinic.vn"
            className={inputClass}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Mật khẩu (12–128 ký tự)
          </label>
          <PasswordInput
            required
            minLength={12}
            maxLength={128}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Nhập mật khẩu..."
          />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Tên hiển thị
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Phòng khám PhysioCare..."
              className={inputClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Loại hình
            </label>
            <select
              value={type}
              onChange={(e) =>
                setType(e.target.value as "INDIVIDUAL" | "BUSINESS")
              }
              className={inputClass}
            >
              <option value="INDIVIDUAL">INDIVIDUAL (Cá nhân)</option>
              <option value="BUSINESS">BUSINESS (Doanh nghiệp)</option>
            </select>
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            Chọn chuyên khoa (ít nhất 1)
          </p>
          <div className="flex max-h-36 flex-wrap gap-2 overflow-y-auto rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
            {specialties.length === 0 ? (
              <p className="text-xs text-slate-500">
                Chưa có chuyên khoa — hãy thêm chuyên khoa trước.
              </p>
            ) : (
              specialties.map((s) => {
                const active = selectedSpecIds.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => toggleSpec(s.id)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? "border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-400 dark:bg-teal-500/20 dark:text-teal-200"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    }`}
                  >
                    {s.name}
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className={secondaryBtnClass}>
            Hủy
          </button>
          <button type="submit" disabled={creating} className={primaryBtnClass}>
            {creating ? "Đang tạo..." : "Tạo nhà cung cấp"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
