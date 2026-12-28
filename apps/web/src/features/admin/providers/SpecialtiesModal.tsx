"use client";

import { useState, type FormEvent } from "react";
import { Pencil, Trash2 } from "lucide-react";
import {
  createSpecialty,
  deleteSpecialty,
  formatErrorMessage,
  updateSpecialty,
  type SpecialtyRecord,
} from "@/lib/adminApi";
import {
  Modal,
  StatusBadge,
  inputClass,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/features/admin/ui";
import { ConfirmModal } from "@/features/admin/AdminControls";
import { useToast } from "@/features/admin/ToastContext";

export function SpecialtiesModal({
  open,
  specialties,
  onClose,
  onCreated,
}: {
  open: boolean;
  specialties: SpecialtyRecord[];
  onClose: () => void;
  onCreated: () => Promise<void>;
}) {
  const { pushToast } = useToast();
  const [name, setName] = useState("");
  const [requiresCertificate, setRequiresCertificate] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<SpecialtyRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  function resetForm() {
    setEditingId(null);
    setName("");
    setRequiresCertificate(true);
  }

  function startEdit(s: SpecialtyRecord) {
    setEditingId(s.id);
    setName(s.name);
    setRequiresCertificate(s.requiresCertificate);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      if (editingId) {
        await updateSpecialty(editingId, {
          name: name.trim(),
          requiresCertificate,
        });
        pushToast({ variant: "success", title: "Đã cập nhật chuyên khoa" });
      } else {
        await createSpecialty({ name: name.trim(), requiresCertificate });
        pushToast({ variant: "success", title: "Đã thêm chuyên khoa mới" });
      }
      resetForm();
      await onCreated();
    } catch (err) {
      pushToast({
        variant: "error",
        title: editingId
          ? "Không thể cập nhật chuyên khoa"
          : "Không thể thêm chuyên khoa",
        description: formatErrorMessage(err),
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteSpecialty(deleteTarget.id);
      pushToast({
        variant: "success",
        title: "Đã xóa chuyên khoa",
        description: deleteTarget.name,
      });
      if (editingId === deleteTarget.id) resetForm();
      setDeleteTarget(null);
      await onCreated();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Không thể xóa chuyên khoa",
        description: formatErrorMessage(err),
      });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <Modal
        open={open}
        onClose={() => {
          resetForm();
          onClose();
        }}
        title="Quản lý chuyên khoa"
        description="Thêm, sửa hoặc xóa chuyên khoa dùng để phân loại nhà cung cấp và yêu cầu chứng chỉ."
      >
        <div className="space-y-4">
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Tên chuyên khoa (vd: Vật lý trị liệu cột sống)..."
                className={inputClass}
              />
              <button
                type="submit"
                disabled={saving}
                className={primaryBtnClass}
              >
                {editingId ? "Lưu" : "Thêm"}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className={secondaryBtnClass}
                >
                  Hủy
                </button>
              )}
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={requiresCertificate}
                onChange={(e) => setRequiresCertificate(e.target.checked)}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              Bắt buộc có chứng chỉ hành nghề (requiresCertificate)
            </label>
          </form>

          <div className="max-h-64 divide-y divide-slate-200 overflow-y-auto rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {specialties.length === 0 ? (
              <p className="p-3 text-xs text-slate-500">
                Chưa có chuyên khoa nào.
              </p>
            ) : (
              specialties.map((s) => {
                const isEditing = editingId === s.id;
                return (
                  <div
                    key={s.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 text-xs ${
                      isEditing
                        ? "bg-teal-50/60 dark:bg-teal-500/10"
                        : ""
                    }`}
                  >
                    <span className="min-w-0 flex-1 truncate font-medium text-slate-800 dark:text-slate-200">
                      {s.name}
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <StatusBadge
                        value={
                          s.requiresCertificate
                            ? "CẦN CHỨNG CHỈ"
                            : "KHÔNG BẮT BUỘC"
                        }
                      />
                      <button
                        type="button"
                        onClick={() => startEdit(s)}
                        aria-label={`Sửa ${s.name}`}
                        title="Sửa chuyên khoa"
                        className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-teal-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-teal-400 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(s)}
                        aria-label={`Xóa ${s.name}`}
                        title="Xóa chuyên khoa"
                        className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </Modal>

      <ConfirmModal
        open={!!deleteTarget}
        title="Xác nhận xóa chuyên khoa"
        description={`Bạn có chắc muốn xóa chuyên khoa "${deleteTarget?.name || ""}"? Hành động này không thể hoàn tác.`}
        confirmLabel="Xóa chuyên khoa"
        variant="danger"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </>
  );
}
