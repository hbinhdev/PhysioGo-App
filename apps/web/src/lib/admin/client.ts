import { API_BASE_URL, refreshSession } from "@/lib/authApi";

export class AdminApiError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface PageMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
}

export interface PagedResponse<T> {
  success?: boolean;
  data: T[];
  meta: PageMeta;
}

export interface CursorResponse<T> {
  success?: boolean;
  data: T[];
  meta?: {
    nextCursor?: string | null;
    limit?: number;
  };
}

let refreshPromise: Promise<void> | null = null;

async function ensureRefreshed(): Promise<void> {
  if (!refreshPromise) {
    refreshPromise = refreshSession()
      .then(() => undefined)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

const REQUEST_TIMEOUT_MS = 20_000;

export interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  formData?: FormData;
  retryOn401?: boolean;
}

export async function adminRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const { method = "GET", body, formData, retryOn401 = true } = options;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  const headers: Record<string, string> = { "x-csrf": "1" };
  if (body !== undefined && !formData) {
    headers["Content-Type"] = "application/json";
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      credentials: "include",
      signal: controller.signal,
      body: formData ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new AdminApiError(408, "Yêu cầu quá thời gian chờ. Vui lòng thử lại.");
    }
    throw new AdminApiError(
      0,
      `Không kết nối được tới máy chủ (${API_BASE_URL}). Hãy kiểm tra API đang chạy.`
    );
  } finally {
    clearTimeout(timeoutId);
  }

  if (res.status === 401 && retryOn401) {
    try {
      await ensureRefreshed();
      return adminRequest<T>(path, { ...options, retryOn401: false });
    } catch {
      throw new AdminApiError(401, "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
    }
  }

  const text = await res.text();
  let parsed: Record<string, unknown> | null = null;
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = null;
    }
  }

  if (!res.ok) {
    const rawMsg = parsed?.message;
    const msg =
      typeof rawMsg === "string"
        ? rawMsg
        : Array.isArray(rawMsg)
          ? String(rawMsg[0])
          : "";
    const code =
      typeof parsed?.code === "string"
        ? parsed.code
        : typeof rawMsg === "string" && /^[A-Z0-9_]+$/.test(rawMsg)
          ? rawMsg
          : undefined;
    throw new AdminApiError(res.status, msg || `Lỗi máy chủ (${res.status})`, code);
  }

  return parsed as T;
}

export function buildQuery(
  params: Record<string, string | number | undefined | null>
): string {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && String(val).trim() !== "") {
      qs.set(key, String(val).trim());
    }
  });
  const str = qs.toString();
  return str ? `?${str}` : "";
}

export function unwrapList<T>(
  input: T[] | { data?: T[] } | null | undefined
): T[] {
  if (!input) return [];
  if (Array.isArray(input)) return input;
  return Array.isArray(input.data) ? input.data : [];
}

export function formatVnd(amount?: number | null): string {
  if (amount === undefined || amount === null || Number.isNaN(amount)) return "—";
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function shortId(id?: string | null): string {
  if (!id) return "—";
  return id.length > 12 ? `${id.slice(0, 8)}…` : id;
}

export function todayInUtc7(): string {
  const now = new Date();
  const utc7 = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return utc7.toISOString().slice(0, 10);
}

export function formatErrorMessage(err: unknown): string {
  if (err instanceof AdminApiError) {
    if (err.code === "RECENT_OTP_REQUIRED") {
      return "Thao tác nhạy cảm yêu cầu xác thực OTP đăng nhập trong vòng 5 phút gần đây. Vui lòng đăng nhập lại.";
    }
    if (err.code === "SPECIALTY_IN_USE") {
      return "Chuyên khoa này đang được nhà cung cấp hoặc lịch hẹn sử dụng, không thể xóa.";
    }
    if (err.code === "ALREADY_EXISTS") {
      return "Dữ liệu đã tồn tại, vui lòng kiểm tra lại.";
    }
    if (err.status === 409) {
      return "Dữ liệu đã được cập nhật bởi phiên khác (xung đột version). Vui lòng tải lại.";
    }
    return err.message;
  }
  if (err instanceof Error) return err.message;
  return "Đã xảy ra lỗi không xác định.";
}
