import type {
  AvailabilitySlotItem,
  AvailabilitySlotsResponse,
  BookingServiceMode,
  DistanceSource,
  ExpertSortBy,
  Gender,
  PaginatedResponse,
  PublicExpertCredential,
  PublicExpertDetail,
  PublicExpertSummary,
  PublicReviewItem,
  PublicServicePackage,
  SearchExpertsQuery,
  SpecialtyTier,
} from '@app/shared';
import { API_BASE_URL, ApiError } from './authApi';

export type {
  AvailabilitySlotItem,
  AvailabilitySlotsResponse,
  BookingServiceMode,
  DistanceSource,
  ExpertSortBy,
  Gender,
  PaginatedResponse,
  PublicExpertCredential,
  PublicExpertDetail,
  PublicExpertSummary,
  PublicReviewItem,
  PublicServicePackage,
  SearchExpertsQuery,
  SpecialtyTier,
};

const REQUEST_TIMEOUT_MS = 15_000;

export function isAbortError(err: unknown): boolean {
  return (
    err instanceof Error &&
    (err.name === 'AbortError' || err.message === 'Aborted')
  );
}

function toQueryString(
  params: Record<string, string | number | undefined>
): string {
  const entries: string[] = [];
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    entries.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  }
  return entries.length > 0 ? `?${entries.join('&')}` : '';
}

async function fetchPublicJson<T>(
  path: string,
  externalSignal?: AbortSignal
): Promise<T> {
  const controller = new AbortController();
  let didTimeout = false;
  const onExternalAbort = () => controller.abort();

  if (externalSignal) {
    if (externalSignal.aborted) {
      const abortErr = new Error('Aborted');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timeoutId = setTimeout(() => {
    didTimeout = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method: 'GET',
      headers: { 'x-client-platform': 'mobile' },
      credentials: 'omit',
      signal: controller.signal,
    });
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
      if (res.status === 429) {
        throw new ApiError(
          429,
          'Bạn thao tác quá nhanh. Vui lòng đợi 1 phút rồi thử lại.'
        );
      }
      const msg =
        typeof parsed?.message === 'string'
          ? parsed.message
          : Array.isArray(parsed?.message)
            ? String(parsed.message[0])
            : `Lỗi máy chủ (${res.status})`;
      throw new ApiError(res.status, msg);
    }
    if (parsed === null) {
      throw new ApiError(res.status, 'Phản hồi máy chủ không hợp lệ.');
    }
    return parsed as unknown as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (externalSignal?.aborted && !didTimeout) {
      const abortErr = new Error('Aborted');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    if (didTimeout || (err instanceof Error && err.name === 'AbortError')) {
      throw new ApiError(408, 'Yêu cầu quá thời gian chờ. Vui lòng thử lại.');
    }
    const detail =
      __DEV__ && err instanceof Error && err.message ? ` (${err.message})` : '';
    throw new ApiError(
      0,
      `Không kết nối được tới máy chủ (${API_BASE_URL})${detail}.`
    );
  } finally {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

export function searchExperts(
  query: SearchExpertsQuery,
  signal?: AbortSignal
): Promise<PaginatedResponse<PublicExpertSummary>> {
  const qs = toQueryString({
    serviceMode: query.serviceMode,
    specialtyTier: query.specialtyTier,
    gender: query.gender,
    minPrice: query.minPrice,
    maxPrice: query.maxPrice,
    lat: query.lat,
    lng: query.lng,
    district: query.district,
    q: query.q,
    sortBy: query.sortBy,
    page: query.page,
    limit: query.limit,
  });
  return fetchPublicJson<PaginatedResponse<PublicExpertSummary>>(
    `/experts${qs}`,
    signal
  );
}

export function getExpertDetail(
  expertId: string,
  coords?: { lat: number; lng: number } | null,
  signal?: AbortSignal
): Promise<PublicExpertDetail> {
  const qs = toQueryString({
    lat: coords?.lat,
    lng: coords?.lng,
  });
  return fetchPublicJson<PublicExpertDetail>(`/experts/${expertId}${qs}`, signal);
}

export function getExpertAvailabilitySlots(
  expertId: string,
  params: {
    date: string;
    serviceMode: BookingServiceMode;
    packageId: string;
  },
  signal?: AbortSignal
): Promise<AvailabilitySlotsResponse> {
  const qs = toQueryString(params);
  return fetchPublicJson<AvailabilitySlotsResponse>(
    `/experts/${expertId}/availability-slots${qs}`,
    signal
  );
}

export function getExpertReviews(
  expertId: string,
  page = 1,
  limit = 10,
  signal?: AbortSignal
): Promise<PaginatedResponse<PublicReviewItem>> {
  const qs = toQueryString({ page, limit });
  return fetchPublicJson<PaginatedResponse<PublicReviewItem>>(
    `/experts/${expertId}/reviews${qs}`,
    signal
  );
}

export function formatVnd(amount: number): string {
  return `${Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}đ`;
}

export function getSpecialtyBadgeLabel(tier: SpecialtyTier): string {
  return tier === 'PHYSIOTHERAPY' ? 'VLTL / Nắn chỉnh' : 'Giãn cơ';
}

export function getInitials(fullName: string): string {
  const parts = fullName
    .replace(/^(BS\.|ThS\.|KTV\.|TS\.)\s*/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'PG';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[parts.length - 2][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
