export interface LoginChallengeResponse {
  challengeId: string;
  expiresIn: number;
  resendAfter: number;
}

export interface AuthUser {
  id: string;
  email: string;
  role: string;
  accessToken?: string;
  isNewUser?: boolean;
}

export type LoginResponse =
  | ({ requiresOtp: true } & LoginChallengeResponse)
  | ({ requiresOtp: false } & AuthUser);

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ||
  "http://localhost:8000/api/v1";

const REQUEST_TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function requestJson<T>(
  path: string,
  method: "GET" | "POST",
  body?: unknown
): Promise<T> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: {
        "x-csrf": "1",
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      credentials: "include",
      signal: controller.signal,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new ApiError(408, "Yêu cầu quá thời gian chờ. Vui lòng thử lại.");
    }
    throw new ApiError(
      0,
      `Không kết nối được tới máy chủ (${API_BASE_URL}). Hãy kiểm tra API đang chạy.`
    );
  } finally {
    clearTimeout(timeoutId);
  }

  const text = await res.text();
  let data: Record<string, unknown> | null = null;
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const serverMsg =
      typeof data?.message === "string"
        ? data.message
        : Array.isArray(data?.message)
          ? String(data.message[0])
          : "";
    throw new ApiError(res.status, serverMsg || `Lỗi máy chủ (${res.status})`);
  }

  return data as T;
}

export function loginWithPassword(
  email: string,
  password: string
): Promise<LoginResponse> {
  return requestJson<LoginResponse>("/auth/login", "POST", {
    email,
    password,
  });
}

export function registerWithEmail(
  email: string,
  password: string,
  role: "CLIENT" | "EXPERT" = "CLIENT"
): Promise<LoginChallengeResponse> {
  return requestJson<LoginChallengeResponse>("/auth/register", "POST", {
    email,
    password,
    role,
  });
}

export function verifyLoginOtp(
  challengeId: string,
  code: string
): Promise<AuthUser> {
  return requestJson<AuthUser>("/auth/verify-otp", "POST", {
    challengeId,
    code,
  });
}

export function loginWithFirebase(
  idToken: string,
  role?: "CLIENT" | "EXPERT"
): Promise<AuthUser> {
  return requestJson<AuthUser>("/auth/firebase", "POST", {
    idToken,
    ...(role ? { role } : {}),
  });
}

export function registerDeviceToken(
  fcmToken: string,
  deviceType: "WEB_PWA" | "IOS" | "ANDROID" = "WEB_PWA"
): Promise<{ ok: boolean; deviceType: string }> {
  return requestJson<{ ok: boolean; deviceType: string }>(
    "/users/devices",
    "POST",
    { fcmToken, deviceType }
  );
}

export interface PresignedUploadResponse {
  uploadUrl: string;
  key: string;
  bucket: string;
  isPrivate: boolean;
  expiresIn: number;
}

export type UploadCategory =
  | "avatar"
  | "id_card_front"
  | "id_card_back"
  | "credential";

export function getCurrentUser(): Promise<AuthUser> {
  return requestJson<AuthUser>("/auth/me", "GET");
}

export function refreshSession(): Promise<AuthUser> {
  return requestJson<AuthUser>("/auth/refresh", "POST");
}

export function requestPresignedUploadUrl(
  category: UploadCategory,
  contentType: "image/jpeg" | "image/png" | "application/pdf",
  fileSizeBytes: number
): Promise<PresignedUploadResponse> {
  return requestJson<PresignedUploadResponse>(
    "/uploads/presigned-url",
    "POST",
    { category, contentType, fileSizeBytes }
  );
}

export async function uploadFileWithPresignedUrl(
  category: UploadCategory,
  file: File
): Promise<string> {
  const allowed = ["image/jpeg", "image/png", "application/pdf"];
  if (!allowed.includes(file.type)) {
    throw new ApiError(400, "Chỉ hỗ trợ định dạng JPG, PNG hoặc PDF.");
  }
  const presigned = await requestPresignedUploadUrl(
    category,
    file.type as "image/jpeg" | "image/png" | "application/pdf",
    file.size
  );
  const putRes = await fetch(presigned.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": file.type },
    body: file,
  });
  if (!putRes.ok) {
    throw new ApiError(putRes.status, "Tải file lên kho lưu trữ thất bại.");
  }
  return presigned.key;
}

export function logoutSession(): Promise<void> {
  return requestJson<void>("/auth/logout", "POST");
}
