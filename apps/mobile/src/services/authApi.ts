import { Platform } from 'react-native';

const DEFAULT_API_BASE =
  Platform.OS === 'android'
    ? 'http://10.0.2.2:8000/api/v1'
    : 'http://localhost:8000/api/v1';

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '') || DEFAULT_API_BASE;

const REQUEST_TIMEOUT_MS = 15_000;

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

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function requestJsonGet<T>(
  path: string,
  accessToken?: string
): Promise<T> {
  const controller = new AbortController();
  let didTimeout = false;
  const timeoutId = setTimeout(() => {
    didTimeout = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method: 'GET',
      headers: {
        'x-client-platform': 'mobile',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      credentials: 'omit',
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new ApiError(res.status, `Lỗi máy chủ (${res.status})`);
    }
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (didTimeout || (err instanceof Error && err.name === 'AbortError')) {
      throw new ApiError(408, 'Yêu cầu quá thời gian chờ. Vui lòng thử lại.');
    }
    const detail =
      __DEV__ && err instanceof Error && err.message ? ` (${err.message})` : '';
    throw new ApiError(0, `Không kết nối được tới máy chủ (${API_BASE_URL})${detail}.`);
  } finally {
    clearTimeout(timeoutId);
  }
}

async function requestJson<T>(
  path: string,
  body: unknown,
  accessToken?: string,
  method: 'POST' | 'PATCH' = 'POST'
): Promise<T> {
  const controller = new AbortController();
  let didTimeout = false;
  const timeoutId = setTimeout(() => {
    didTimeout = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'x-csrf': '1',
        'x-client-platform': 'mobile',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      credentials: 'omit',
      signal: controller.signal,
      body: JSON.stringify(body),
    });
  } catch (err) {
    if (didTimeout || (err instanceof Error && err.name === 'AbortError')) {
      throw new ApiError(408, 'Yêu cầu quá thời gian chờ. Vui lòng thử lại.');
    }
    const detail =
      __DEV__ && err instanceof Error && err.message ? ` (${err.message})` : '';
    throw new ApiError(
      0,
      `Không kết nối được tới máy chủ (${API_BASE_URL})${detail}. Hãy kiểm tra API đang chạy.`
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
      typeof data?.message === 'string'
        ? data.message
        : Array.isArray(data?.message)
          ? String(data.message[0])
          : '';
    throw new ApiError(res.status, serverMsg || `Lỗi máy chủ (${res.status})`);
  }

  return data as T;
}

export function loginWithPassword(
  email: string,
  password: string
): Promise<LoginResponse> {
  return requestJson<LoginResponse>('/auth/login', {
    email,
    password,
  });
}

export function registerWithEmail(
  email: string,
  password: string,
  role: 'CLIENT' | 'EXPERT' = 'CLIENT'
): Promise<LoginChallengeResponse> {
  return requestJson<LoginChallengeResponse>('/auth/register', {
    email,
    password,
    role,
  });
}

export function verifyLoginOtp(
  challengeId: string,
  code: string
): Promise<AuthUser> {
  return requestJson<AuthUser>('/auth/verify-otp', {
    challengeId,
    code,
  });
}

export function loginWithFirebase(
  idToken: string,
  role?: 'CLIENT' | 'EXPERT'
): Promise<AuthUser> {
  return requestJson<AuthUser>('/auth/firebase', {
    idToken,
    ...(role ? { role } : {}),
  });
}

export interface PresignedUploadResponse {
  provider?: 's3' | 'cloudinary';
  uploadUrl: string;
  key: string;
  bucket: string;
  isPrivate: boolean;
  expiresIn: number;
  fields?: Record<string, string>;
}

export type UploadCategory =
  | 'avatar'
  | 'id_card_front'
  | 'id_card_back'
  | 'credential';

export function getCurrentUser(accessToken: string): Promise<AuthUser> {
  return requestJsonGet<AuthUser>('/auth/me', accessToken);
}

export function requestPresignedUploadUrl(
  category: UploadCategory,
  contentType: 'image/jpeg' | 'image/png' | 'application/pdf',
  fileSizeBytes: number,
  accessToken?: string
): Promise<PresignedUploadResponse> {
  return requestJson<PresignedUploadResponse>(
    '/uploads/presigned-url',
    { category, contentType, fileSizeBytes },
    accessToken
  );
}

export interface PickedUploadFile {
  uri: string;
  name: string;
  mimeType: 'image/jpeg' | 'image/png' | 'application/pdf';
  size: number;
}

export interface CompleteProfilePayload {
  fullName: string;
  phone: string;
  gender: 'MALE' | 'FEMALE' | 'OTHER';
  district?: string;
  careGoals?: string[];
  expertProfile?: {
    specialtyTier: 'STRETCHING' | 'PHYSIOTHERAPY';
    yearsOfExperience: number;
    serviceMode: 'HOME' | 'CLINIC' | 'BOTH';
    idCardNumber: string;
    idCardFrontKey: string;
    idCardBackKey: string;
    bio?: string;
    credentials: Array<{ title: string; fileKey?: string }>;
  };
}

export interface UserProfileData {
  id: string;
  email: string;
  role: string;
  fullName: string | null;
  phone: string | null;
  gender: 'MALE' | 'FEMALE' | 'OTHER' | null;
  district: string | null;
  careGoals: string[];
  profileCompleted: boolean;
  expertProfile: {
    id: string;
    specialtyTier: 'STRETCHING' | 'PHYSIOTHERAPY';
    yearsOfExperience: number;
    serviceMode: 'HOME' | 'CLINIC' | 'BOTH';
    idCardNumber: string;
    idCardFrontKey: string;
    idCardBackKey: string;
    bio?: string;
    verificationStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
    credentials: Array<{ id: string; title: string; fileKey?: string }>;
  } | null;
}

export function getUserProfile(
  accessToken?: string
): Promise<UserProfileData> {
  return requestJsonGet<UserProfileData>('/users/profile', accessToken);
}

export function completeUserProfile(
  payload: CompleteProfilePayload,
  accessToken?: string
): Promise<UserProfileData> {
  return requestJson<UserProfileData>(
    '/users/profile',
    payload,
    accessToken,
    'PATCH'
  );
}

export async function uploadDocumentFile(
  category: UploadCategory,
  file: PickedUploadFile,
  accessToken?: string
): Promise<string> {
  let presigned: PresignedUploadResponse;
  try {
    presigned = await requestPresignedUploadUrl(
      category,
      file.mimeType,
      Math.max(1, file.size),
      accessToken
    );
  } catch (err) {
    // Allow local dev testing of profile persistence before S3/R2 buckets are configured
    if (__DEV__ && err instanceof ApiError && err.status === 503) {
      return `local-dev://${category}/${file.name}`;
    }
    throw err;
  }

  if (presigned.provider === 'cloudinary' && presigned.fields) {
    const formData = new FormData();
    for (const [fieldKey, fieldValue] of Object.entries(presigned.fields)) {
      formData.append(fieldKey, fieldValue);
    }
    formData.append('file', {
      uri: file.uri,
      name: file.name,
      type: file.mimeType,
    } as unknown as Blob);

    const uploadRes = await fetch(presigned.uploadUrl, {
      method: 'POST',
      body: formData,
    });
    if (!uploadRes.ok) {
      throw new ApiError(
        uploadRes.status,
        `Tải tệp lên Cloudinary thất bại (${uploadRes.status}).`
      );
    }
    const uploaded = (await uploadRes.json().catch(() => null)) as
      | { public_id?: string }
      | null;
    return uploaded?.public_id || presigned.key;
  }

  const localRes = await fetch(file.uri);
  const blob = await localRes.blob();
  const uploadRes = await fetch(presigned.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': file.mimeType },
    body: blob,
  });
  if (!uploadRes.ok) {
    throw new ApiError(
      uploadRes.status,
      `Tải tệp lên thất bại (${uploadRes.status}).`
    );
  }
  return presigned.key;
}

export function registerDeviceToken(
  fcmToken: string,
  deviceType: 'IOS' | 'ANDROID',
  accessToken?: string
): Promise<{ ok: boolean; deviceType: string }> {
  return requestJson<{ ok: boolean; deviceType: string }>(
    '/users/devices',
    { fcmToken, deviceType },
    accessToken
  );
}
