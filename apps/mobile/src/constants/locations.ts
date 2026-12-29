import { Platform } from 'react-native';
import * as Location from 'expo-location';
import type {
  PlaceAutocompleteResponse,
  PlaceDetailsResponse,
} from '@app/shared';
import { API_BASE_URL } from '../services/authApi';
import { normalizeViText } from './profileOptions';

export interface SelectedLocation {
  label: string;
  district: string | null;
  lat: number;
  lng: number;
  source: 'PRESET' | 'GPS' | 'PLACES';
}

export interface AddressSuggestion {
  id: string;
  label: string;
  secondaryText: string;
  source: 'PRESET' | 'PLACES';
  presetLocation?: SelectedLocation;
  resolvedLocation?: SelectedLocation;
  placeId?: string;
}

export const DA_NANG_DISTRICTS: Array<SelectedLocation & { district: string }> = [
  {
    label: 'Quận Hải Châu, Đà Nẵng',
    district: 'Quận Hải Châu, Đà Nẵng',
    lat: 16.0604,
    lng: 108.2216,
    source: 'PRESET',
  },
  {
    label: 'Quận Thanh Khê, Đà Nẵng',
    district: 'Quận Thanh Khê, Đà Nẵng',
    lat: 16.0668,
    lng: 108.1912,
    source: 'PRESET',
  },
  {
    label: 'Quận Sơn Trà, Đà Nẵng',
    district: 'Quận Sơn Trà, Đà Nẵng',
    lat: 16.0715,
    lng: 108.2389,
    source: 'PRESET',
  },
  {
    label: 'Quận Ngũ Hành Sơn, Đà Nẵng',
    district: 'Quận Ngũ Hành Sơn, Đà Nẵng',
    lat: 16.0289,
    lng: 108.2435,
    source: 'PRESET',
  },
  {
    label: 'Quận Cẩm Lệ, Đà Nẵng',
    district: 'Quận Cẩm Lệ, Đà Nẵng',
    lat: 16.0205,
    lng: 108.2044,
    source: 'PRESET',
  },
  {
    label: 'Quận Liên Chiểu, Đà Nẵng',
    district: 'Quận Liên Chiểu, Đà Nẵng',
    lat: 16.0748,
    lng: 108.1518,
    source: 'PRESET',
  },
  {
    label: 'Huyện Hòa Vang, Đà Nẵng',
    district: 'Huyện Hòa Vang, Đà Nẵng',
    lat: 16.0044,
    lng: 108.1206,
    source: 'PRESET',
  },
];

export const DEFAULT_LOCATION: SelectedLocation = DA_NANG_DISTRICTS[0];

const PLACES_TIMEOUT_MS = 10_000;

function isValidLatLng(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function createPlacesSessionToken(): string {
  return `pg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

async function fetchPlaceJson<T>(
  url: string,
  externalSignal?: AbortSignal
): Promise<T> {
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      const abortErr = new Error('Aborted');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const timeoutId = setTimeout(() => controller.abort(), PLACES_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      headers: { 'x-client-platform': 'mobile' },
      credentials: 'omit',
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Places HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

export async function searchAddressSuggestions(
  rawQuery: string,
  sessionToken?: string,
  signal?: AbortSignal
): Promise<AddressSuggestion[]> {
  const query = rawQuery.trim();
  const normalized = normalizeViText(query);

  const presetMatches: AddressSuggestion[] = DA_NANG_DISTRICTS.filter((item) =>
    normalized ? normalizeViText(item.label).includes(normalized) : true
  ).map((loc) => ({
    id: `preset-${loc.district}`,
    label: loc.label,
    secondaryText: 'Khu vực Đà Nẵng (mặc định)',
    source: 'PRESET',
    presetLocation: loc,
  }));

  if (!query || query.length < 2) {
    return presetMatches;
  }

  const tokenParam = sessionToken
    ? `&sessionToken=${encodeURIComponent(sessionToken)}`
    : '';
  const url =
    `${API_BASE_URL}/experts/places/autocomplete` +
    `?input=${encodeURIComponent(query)}` +
    tokenParam;
  const data = await fetchPlaceJson<PlaceAutocompleteResponse>(url, signal);
  if (!data.configured || data.provider === 'FALLBACK' || !Array.isArray(data.items)) {
    throw new Error('Không thể tải gợi ý địa chỉ.');
  }
  if (data.items.length === 0) return presetMatches;
  const placeItems: AddressSuggestion[] = data.items.map((p) => {
    const hasInlineCoords = isValidLatLng(p.lat, p.lng);
    const resolvedLocation: SelectedLocation | undefined = hasInlineCoords
      ? {
          label:
            p.secondaryText && !p.label.includes(p.secondaryText)
              ? `${p.label}, ${p.secondaryText}`
              : p.label,
          district: p.district || p.secondaryText || p.label,
          lat: p.lat as number,
          lng: p.lng as number,
          source: 'PLACES',
        }
      : undefined;
    return {
      id: `place-${p.placeId}`,
      placeId: p.placeId,
      label: p.label,
      secondaryText: p.secondaryText,
      source: 'PLACES',
      ...(resolvedLocation ? { resolvedLocation } : {}),
    };
  });
  return [...placeItems, ...presetMatches].slice(0, 10);
}

export async function resolvePlaceCoordinates(
  suggestion: AddressSuggestion,
  sessionToken?: string,
  signal?: AbortSignal
): Promise<SelectedLocation> {
  if (suggestion.presetLocation) {
    return suggestion.presetLocation;
  }
  if (suggestion.resolvedLocation) {
    return suggestion.resolvedLocation;
  }
  if (!suggestion.placeId) {
    throw new Error('Địa chỉ không hợp lệ. Vui lòng chọn quận/huyện.');
  }

  const tokenParam = sessionToken
    ? `&sessionToken=${encodeURIComponent(sessionToken)}`
    : '';
  const url =
    `${API_BASE_URL}/experts/places/details` +
    `?placeId=${encodeURIComponent(suggestion.placeId)}` +
    tokenParam;
  const data = await fetchPlaceJson<PlaceDetailsResponse>(url, signal).catch(
    (err) => {
      if (err instanceof Error && err.name === 'AbortError') throw err;
      throw new Error('Không lấy được tọa độ địa chỉ. Vui lòng chọn quận/huyện.');
    }
  );
  if (!isValidLatLng(data.lat, data.lng)) {
    throw new Error('Địa chỉ không có tọa độ hợp lệ.');
  }

  return {
    label: data.label || suggestion.label,
    district: data.district || suggestion.secondaryText || suggestion.label,
    lat: data.lat,
    lng: data.lng,
    source: 'PLACES',
  };
}

interface GeolocationLike {
  getCurrentPosition: (
    success: (pos: { coords: { latitude: number; longitude: number } }) => void,
    error: (err: { code?: number; message?: string }) => void,
    options?: { enableHighAccuracy?: boolean; timeout?: number; maximumAge?: number }
  ) => void;
}

export async function getCurrentGpsLocation(): Promise<SelectedLocation> {
  if (Platform.OS !== 'web') {
    const permissionDeniedMsg =
      'Bạn chưa cấp quyền vị trí. Vui lòng bật quyền vị trí trong cài đặt hoặc chọn quận/huyện.';
    const servicesOffMsg =
      'Dịch vụ định vị (GPS) đang tắt. Vui lòng bật vị trí trên thiết bị hoặc chọn quận/huyện.';
    const failedMsg =
      'Không thể lấy vị trí GPS lúc này. Vui lòng thử lại hoặc chọn quận/huyện.';

    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      throw new Error(permissionDeniedMsg);
    }

    const servicesEnabled = await Location.hasServicesEnabledAsync().catch(
      () => true
    );
    if (!servicesEnabled) {
      throw new Error(servicesOffMsg);
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const pos = await Promise.race([
        Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error(failedMsg)), 8000);
        }),
      ]);
      return {
        label: 'Vị trí hiện tại (GPS)',
        district: null,
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        source: 'GPS',
      };
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message === permissionDeniedMsg ||
          err.message === servicesOffMsg ||
          err.message === failedMsg)
      ) {
        throw err;
      }
      throw new Error(failedMsg);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  const nav = (globalThis as { navigator?: { geolocation?: GeolocationLike } })
    .navigator;
  const geolocation = nav?.geolocation;

  if (!geolocation) {
    throw new Error(
      'Trình duyệt chưa hỗ trợ định vị GPS trực tiếp. Vui lòng chọn quận/huyện bên dưới.'
    );
  }

  return new Promise((resolve, reject) => {
    geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          label: 'Vị trí hiện tại (GPS)',
          district: null,
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          source: 'GPS',
        });
      },
      () => {
        reject(
          new Error(
            'Không truy cập được quyền vị trí. Hãy chọn quận/huyện hoặc tìm địa chỉ.'
          )
        );
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
    );
  });
}
