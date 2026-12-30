import { NativeModules, Platform } from 'react-native';
import {
  clearAuthSession,
  loadAuthSession,
  saveAuthSession,
} from './sessionStorage';
import type {
  BookingHealthScreening,
  BookingPaymentMethod,
  BookingSessionNote,
  BookingStatus,
  ExpertAvailabilityConfig,
  ExpertBookingItem,
  UpsertSessionNoteRequest,
  WeeklyScheduleSlot,
} from '@app/shared';

export type {
  BookingHealthScreening,
  BookingPaymentMethod,
  BookingSessionNote,
  BookingStatus,
  ExpertAvailabilityConfig,
  ExpertBookingItem,
  UpsertSessionNoteRequest,
  WeeklyScheduleSlot,
};

function resolveApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
  if (!configured) {
    throw new Error(
      'Thiếu biến môi trường EXPO_PUBLIC_API_URL trong apps/mobile/.env.'
    );
  }

  if (__DEV__ && Platform.OS === 'android') {
    const isLoopback =
      configured.includes('://localhost:') ||
      configured.includes('://127.0.0.1:');
    if (isLoopback) {
      const scriptUrl = String(
        (NativeModules as { SourceCode?: { scriptURL?: string } })?.SourceCode
          ?.scriptURL ?? ''
      );
      const match = scriptUrl.match(/^https?:\/\/([^:/]+)/);
      const metroHost = match?.[1];
      if (metroHost && metroHost !== 'localhost' && metroHost !== '127.0.0.1') {
        return configured.replace(
          /:\/\/(localhost|127\.0\.0\.1):/,
          `://${metroHost}:`
        );
      }
    }
  }
  return configured;
}

export const API_BASE_URL = resolveApiBaseUrl();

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
  refreshToken?: string;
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

let onSessionChange: ((user: AuthUser | null) => void) | null = null;
let refreshInFlight: Promise<AuthUser | null> | null = null;

export function setSessionRefreshedHandler(
  handler: ((user: AuthUser | null) => void) | null
): void {
  onSessionChange = handler;
}

export async function refreshAuthSession(
  explicitRefreshToken?: string
): Promise<AuthUser | null> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const stored = await loadAuthSession();
    const tokenToUse = explicitRefreshToken ?? stored?.refreshToken;
    if (!tokenToUse) return null;

    try {
      const refreshed = await requestJson<AuthUser>(
        '/auth/refresh',
        { refreshToken: tokenToUse },
        undefined,
        'POST',
        true
      );
      const nextUser: AuthUser = {
        ...refreshed,
        refreshToken: refreshed.refreshToken ?? tokenToUse,
      };
      await saveAuthSession(nextUser);
      onSessionChange?.(nextUser);
      return nextUser;
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        await clearAuthSession();
        onSessionChange?.(null);
      }
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

export async function logoutSession(
  accessToken?: string,
  refreshToken?: string
): Promise<void> {
  try {
    await requestJson<void>(
      '/auth/logout',
      refreshToken ? { refreshToken } : {},
      accessToken,
      'POST',
      true
    );
  } catch {
    // Best-effort server revocation; local session is always cleared
  } finally {
    await clearAuthSession();
  }
}

async function requestJsonGet<T>(
  path: string,
  accessToken?: string,
  retried = false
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
    if (res.status === 401 && accessToken && !retried) {
      const next = await refreshAuthSession();
      if (next?.accessToken) {
        return requestJsonGet<T>(path, next.accessToken, true);
      }
    }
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
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE' = 'POST',
  retried = false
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
      body: method === 'DELETE' ? undefined : JSON.stringify(body),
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

  if (
    res.status === 401 &&
    accessToken &&
    !retried &&
    path !== '/auth/refresh' &&
    path !== '/auth/logout'
  ) {
    const next = await refreshAuthSession();
    if (next?.accessToken) {
      return requestJson<T>(path, body, next.accessToken, method, true);
    }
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
    if (res.status === 429) {
      throw new ApiError(
        429,
        'Bạn thao tác quá nhanh. Vui lòng đợi 1 phút rồi thử lại.'
      );
    }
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

export function resendOtpCode(
  challengeId: string
): Promise<LoginChallengeResponse> {
  return requestJson<LoginChallengeResponse>('/auth/resend-otp', {
    challengeId,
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
  | 'credential'
  | 'check_in';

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
  avatarUrl?: string;
  district?: string;
  careGoals?: string[];
  expertProfile?: {
    specialtyTier: 'STRETCHING' | 'PHYSIOTHERAPY';
    yearsOfExperience: number;
    serviceMode: 'HOME' | 'CLINIC' | 'BOTH';
    idCardNumber: string;
    idCardFrontKey: string;
    idCardBackKey: string;
    idCardFrontUrl?: string | null;
    idCardBackUrl?: string | null;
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
  avatarUrl: string | null;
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
    idCardFrontUrl?: string | null;
    idCardBackUrl?: string | null;
    bio?: string;
    verificationStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
    credentials: Array<{
      id: string;
      title: string;
      fileKey?: string;
      fileUrl?: string | null;
    }>;
  } | null;
}

export function getUserProfile(
  accessToken?: string
): Promise<UserProfileData> {
  return requestJsonGet<UserProfileData>('/users/profile', accessToken);
}

export function changePassword(
  currentPassword: string,
  newPassword: string,
  accessToken?: string
): Promise<void> {
  return requestJson<void>(
    '/auth/password',
    { currentPassword, newPassword },
    accessToken,
    'POST'
  );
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

function uploadFormDataWithXhr(
  url: string,
  formData: FormData
): Promise<{ public_id?: string; secure_url?: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.timeout = 30_000;
    xhr.onload = () => {
      type CloudinaryUploadBody = {
        public_id?: string;
        secure_url?: string;
        error?: { message?: string };
      };
      let parsed: CloudinaryUploadBody | null = null;
      try {
        parsed = xhr.responseText
          ? (JSON.parse(xhr.responseText) as CloudinaryUploadBody)
          : null;
      } catch {
        parsed = null;
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(parsed ?? {});
      } else {
        reject(
          new ApiError(
            xhr.status || 500,
            parsed?.error?.message ||
              `Tải tệp lên Cloudinary thất bại (${xhr.status}).`
          )
        );
      }
    };
    xhr.onerror = () => {
      reject(
        new ApiError(0, 'Không thể kết nối tới Cloudinary để tải tệp lên.')
      );
    };
    xhr.ontimeout = () => {
      reject(new ApiError(408, 'Tải tệp lên Cloudinary quá thời gian chờ.'));
    };
    xhr.send(formData);
  });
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

    const uploaded = await uploadFormDataWithXhr(presigned.uploadUrl, formData);
    if (
      (category === 'avatar' || category === 'check_in') &&
      uploaded.secure_url
    ) {
      return uploaded.secure_url;
    }
    return uploaded.public_id || presigned.key;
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

export function getExpertAvailability(
  accessToken?: string
): Promise<ExpertAvailabilityConfig> {
  return requestJsonGet<ExpertAvailabilityConfig>(
    '/users/availability',
    accessToken
  );
}

export function updateExpertAvailability(
  payload: ExpertAvailabilityConfig,
  accessToken?: string
): Promise<ExpertAvailabilityConfig> {
  return requestJson<ExpertAvailabilityConfig>(
    '/users/availability',
    payload,
    accessToken,
    'PUT'
  );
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

export type SpecialtyTier = 'STRETCHING' | 'PHYSIOTHERAPY';
export type VerificationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface ExpertServicePackage {
  id: string;
  userId: string;
  name: string;
  description: string | null;
  specialtyTier: SpecialtyTier;
  durationMinutes: number;
  clinicPriceVnd: number | null;
  homePriceVnd: number | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExpertServiceCatalogResponse {
  verificationStatus: VerificationStatus | null;
  approvedSpecialtyTier: SpecialtyTier | null;
  acceptsHome: boolean;
  acceptsClinic: boolean;
  items: ExpertServicePackage[];
}

export interface CreateServicePackageRequest {
  name: string;
  description?: string;
  specialtyTier?: SpecialtyTier;
  durationMinutes: number;
  clinicPriceVnd?: number | null;
  homePriceVnd?: number | null;
  isActive?: boolean;
}

export type UpdateServicePackageRequest = Partial<CreateServicePackageRequest>;

export function getMyServiceCatalog(
  accessToken?: string
): Promise<ExpertServiceCatalogResponse> {
  return requestJsonGet<ExpertServiceCatalogResponse>(
    '/expert-services/me',
    accessToken
  );
}

export function createServicePackage(
  payload: CreateServicePackageRequest,
  accessToken?: string
): Promise<ExpertServicePackage> {
  return requestJson<ExpertServicePackage>(
    '/expert-services',
    payload,
    accessToken,
    'POST'
  );
}

export function updateServicePackage(
  packageId: string,
  payload: UpdateServicePackageRequest,
  accessToken?: string
): Promise<ExpertServicePackage> {
  return requestJson<ExpertServicePackage>(
    `/expert-services/${packageId}`,
    payload,
    accessToken,
    'PATCH'
  );
}

export function deleteServicePackage(
  packageId: string,
  accessToken?: string
): Promise<{ deleted: boolean; id: string }> {
  return requestJson<{ deleted: boolean; id: string }>(
    `/expert-services/${packageId}`,
    {},
    accessToken,
    'DELETE'
  );
}

export function getMyExpertBookings(
  accessToken?: string
): Promise<ExpertBookingItem[]> {
  return requestJsonGet<ExpertBookingItem[]>(
    '/expert-bookings/me',
    accessToken
  );
}

export function acceptExpertBooking(
  bookingId: string,
  accessToken?: string
): Promise<ExpertBookingItem> {
  return requestJson<ExpertBookingItem>(
    `/expert-bookings/${bookingId}/accept`,
    {},
    accessToken,
    'POST'
  );
}

export function rejectExpertBooking(
  bookingId: string,
  reason: string,
  accessToken?: string
): Promise<ExpertBookingItem> {
  return requestJson<ExpertBookingItem>(
    `/expert-bookings/${bookingId}/reject`,
    { reason },
    accessToken,
    'POST'
  );
}

export function cancelExpertBooking(
  bookingId: string,
  reason: string,
  accessToken?: string
): Promise<ExpertBookingItem> {
  return requestJson<ExpertBookingItem>(
    `/expert-bookings/${bookingId}/cancel`,
    { reason },
    accessToken,
    'POST'
  );
}

export function departExpertBooking(
  bookingId: string,
  accessToken?: string
): Promise<ExpertBookingItem> {
  return requestJson<ExpertBookingItem>(
    `/expert-bookings/${bookingId}/depart`,
    {},
    accessToken,
    'POST'
  );
}

export function checkInExpertBooking(
  bookingId: string,
  checkInPhotoUrl: string,
  accessToken?: string
): Promise<ExpertBookingItem> {
  return requestJson<ExpertBookingItem>(
    `/expert-bookings/${bookingId}/check-in`,
    { checkInPhotoUrl },
    accessToken,
    'POST'
  );
}

export function checkOutExpertBooking(
  bookingId: string,
  postSessionNotes?: string,
  accessToken?: string
): Promise<ExpertBookingItem> {
  return requestJson<ExpertBookingItem>(
    `/expert-bookings/${bookingId}/check-out`,
    postSessionNotes ? { postSessionNotes } : {},
    accessToken,
    'POST'
  );
}

export function upsertExpertSessionNote(
  bookingId: string,
  payload: {
    muscleJointAssessment: string;
    techniquesPerformed: string;
    homeExercises: string;
  },
  accessToken?: string
): Promise<ExpertBookingItem> {
  return requestJson<ExpertBookingItem>(
    `/expert-bookings/${bookingId}/session-note`,
    payload,
    accessToken,
    'PUT'
  );
}

export type WalletTransactionType =
  | 'BOOKING_EARNING'
  | 'TOP_UP'
  | 'WITHDRAW'
  | 'PLATFORM_FEE';
export type WalletTransactionStatus = 'COMPLETED' | 'PENDING' | 'REJECTED';

export interface WalletTransactionItem {
  id: string;
  type: WalletTransactionType;
  amountVnd: number;
  status: WalletTransactionStatus;
  bookingId: string | null;
  bankName: string | null;
  bankAccountNumber: string | null;
  bankAccountName: string | null;
  note: string | null;
  createdAt: string;
}

export interface ExpertWalletSummary {
  balanceVnd: number;
  pendingWithdrawVnd: number;
  transactions: WalletTransactionItem[];
}

export function getMyExpertWallet(
  accessToken?: string
): Promise<ExpertWalletSummary> {
  return requestJsonGet<ExpertWalletSummary>(
    '/expert-wallet/me',
    accessToken
  );
}

export function topUpExpertWallet(
  amountVnd: number,
  note?: string,
  accessToken?: string
): Promise<ExpertWalletSummary> {
  return requestJson<ExpertWalletSummary>(
    '/expert-wallet/top-up',
    { amountVnd, note },
    accessToken,
    'POST'
  );
}

export function withdrawExpertWallet(
  payload: {
    amountVnd: number;
    bankName: string;
    bankAccountNumber: string;
    bankAccountName: string;
    note?: string;
  },
  accessToken?: string
): Promise<ExpertWalletSummary> {
  return requestJson<ExpertWalletSummary>(
    '/expert-wallet/withdraw',
    payload,
    accessToken,
    'POST'
  );
}




