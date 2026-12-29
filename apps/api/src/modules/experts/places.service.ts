import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  PlaceAutocompleteResponse,
  PlaceDetailsResponse,
  PlacesProvider,
  PlaceSuggestionItem,
} from '@app/shared';

const PLACES_TIMEOUT_MS = 4500;
const DA_NANG_CENTER = { lat: 16.0604, lng: 108.2216 };
const VN_BBOX = '102.1,8.1,109.5,23.4';
const AUTOCOMPLETE_CACHE_TTL_MS = 5 * 60 * 1000;
const AUTOCOMPLETE_CACHE_MAX = 200;
const PHOTON_DETAILS_CACHE_TTL_MS = 30 * 60 * 1000;
const PHOTON_DETAILS_CACHE_MAX = 500;
const REMOTE_PROVIDER_CACHE_TTL_MS = 30 * 60 * 1000;
const REMOTE_PROVIDER_CACHE_MAX = 500;
const DEFAULT_PHOTON_BASE_URL = 'https://photon.komoot.io';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

interface PhotonFeature {
  geometry?: {
    coordinates?: unknown;
  };
  properties?: {
    osm_type?: string;
    osm_id?: number | string;
    name?: string;
    housenumber?: string;
    street?: string;
    district?: string;
    county?: string;
    locality?: string;
    city?: string;
    state?: string;
    countrycode?: string;
  };
}

interface PhotonPayload {
  features?: PhotonFeature[];
}

interface GoongCompound {
  commune?: string;
  district?: string;
  province?: string;
}

interface GoongAutocompletePayload {
  status?: string;
  predictions?: Array<{
    place_id: string;
    description: string;
    structured_formatting?: {
      main_text?: string;
      secondary_text?: string;
    };
    compound?: GoongCompound;
    deprecated_compound?: GoongCompound;
  }>;
}

interface GoongPlaceDetailsPayload {
  status?: string;
  result?: {
    formatted_address?: string;
    geometry?: {
      location?: {
        lat?: number;
        lng?: number;
      };
    };
    compound?: GoongCompound;
    deprecated_compound?: GoongCompound;
  };
}

interface GoogleAutocompletePayload {
  status?: string;
  predictions?: Array<{
    place_id: string;
    description: string;
    structured_formatting?: {
      main_text?: string;
      secondary_text?: string;
    };
  }>;
}

interface GooglePlaceDetailsPayload {
  status?: string;
  result?: {
    formatted_address?: string;
    geometry?: {
      location?: {
        lat?: number;
        lng?: number;
      };
    };
    address_components?: Array<{
      long_name?: string;
      types?: string[];
    }>;
  };
}

function parseValidCoords(
  lat: unknown,
  lng: unknown,
): { lat: number; lng: number } | null {
  if (
    typeof lat !== 'number' ||
    typeof lng !== 'number' ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }
  return { lat, lng };
}

function dedupeParts(parts: Array<string | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of parts) {
    const trimmed = raw?.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

function extractGoongDistrict(
  compound?: GoongCompound,
  deprecatedCompound?: GoongCompound,
): string | undefined {
  const parts = deprecatedCompound?.district
    ? dedupeParts([
        deprecatedCompound.district,
        deprecatedCompound.province || compound?.province,
      ])
    : dedupeParts([compound?.commune, compound?.province]);
  return parts.length > 0 ? parts.join(', ') : undefined;
}

@Injectable()
export class PlacesService {
  private readonly logger = new Logger(PlacesService.name);
  private readonly autocompleteCache = new Map<
    string,
    CacheEntry<PlaceAutocompleteResponse>
  >();
  private readonly photonDetailsCache = new Map<
    string,
    CacheEntry<PlaceDetailsResponse>
  >();
  private readonly remoteProviderByPlaceId = new Map<
    string,
    CacheEntry<'GOONG' | 'GOOGLE_PLACES'>
  >();

  constructor(private readonly config: ConfigService) {}

  private getGoongApiKey(): string {
    return (this.config.get<string>('GOONG_API_KEY') ?? '').trim();
  }

  private getGoogleApiKey(): string {
    return (this.config.get<string>('GOOGLE_MAPS_API_KEY') ?? '').trim();
  }

  private getPhotonBaseUrl(): string {
    const configured = (this.config.get<string>('PHOTON_BASE_URL') ?? '').trim();
    return (configured || DEFAULT_PHOTON_BASE_URL).replace(/\/+$/, '');
  }

  private resolveProviderChain(): PlacesProvider[] {
    const mode =
      (this.config.get<string>('PLACES_PROVIDER') ?? 'auto')
        .trim()
        .toLowerCase() || 'auto';
    const goongKey = this.getGoongApiKey();
    const googleKey = this.getGoogleApiKey();

    if (mode === 'off') return [];
    if (mode === 'goong') return goongKey ? ['GOONG'] : [];
    if (mode === 'google') return googleKey ? ['GOOGLE_PLACES'] : [];
    if (mode === 'photon') return ['PHOTON_OSM'];

    const chain: PlacesProvider[] = [];
    if (goongKey) chain.push('GOONG');
    if (googleKey) chain.push('GOOGLE_PLACES');
    chain.push('PHOTON_OSM');
    return chain;
  }

  private getFromCache<T>(
    cache: Map<string, CacheEntry<T>>,
    key: string,
  ): T | null {
    const entry = cache.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      cache.delete(key);
      return null;
    }
    return entry.value;
  }

  private setInCache<T>(
    cache: Map<string, CacheEntry<T>>,
    key: string,
    value: T,
    ttlMs: number,
    maxEntries: number,
  ): void {
    if (cache.has(key)) {
      cache.delete(key);
    } else if (cache.size >= maxEntries) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey !== undefined) {
        cache.delete(oldestKey);
      }
    }
    cache.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  private async fetchJson<T>(
    provider: PlacesProvider,
    url: string,
    headers?: Record<string, string>,
  ): Promise<T | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PLACES_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        ...(headers ? { headers } : {}),
      });
      if (!res.ok) {
        this.logger.warn(`${provider} upstream responded ${res.status}`);
        return null;
      }
      return (await res.json()) as T;
    } catch {
      this.logger.warn(`${provider} upstream request failed or timed out`);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async autocomplete(
    rawInput: string,
    sessionToken?: string,
  ): Promise<PlaceAutocompleteResponse> {
    const chain = this.resolveProviderChain();
    if (chain.length === 0) {
      return {
        provider: 'FALLBACK',
        configured: false,
        items: [],
      };
    }

    const input = rawInput.trim();
    if (input.length < 2) {
      return {
        provider: chain[0],
        configured: true,
        items: [],
      };
    }

    for (const provider of chain) {
      const result =
        provider === 'GOONG'
          ? await this.autocompleteGoong(input, sessionToken)
          : provider === 'GOOGLE_PLACES'
            ? await this.autocompleteGoogle(input, sessionToken)
            : await this.autocompletePhoton(input);

      if (result.provider !== 'FALLBACK') {
        return result;
      }
    }

    return {
      provider: 'FALLBACK',
      configured: true,
      items: [],
    };
  }

  private async autocompletePhoton(
    input: string,
  ): Promise<PlaceAutocompleteResponse> {
    const baseUrl = this.getPhotonBaseUrl();
    const cacheKey = `${baseUrl}|${input.toLowerCase()}`;
    const cached = this.getFromCache(this.autocompleteCache, cacheKey);
    if (cached) {
      for (const item of cached.items) {
        const coords = parseValidCoords(item.lat, item.lng);
        if (
          coords &&
          !this.getFromCache(this.photonDetailsCache, item.placeId)
        ) {
          const fullLabel =
            item.secondaryText !== 'Việt Nam' &&
            !item.label.toLowerCase().includes(item.secondaryText.toLowerCase())
              ? `${item.label}, ${item.secondaryText}`
              : item.label;
          this.setInCache(
            this.photonDetailsCache,
            item.placeId,
            {
              placeId: item.placeId,
              label: fullLabel,
              district: item.district || item.label,
              lat: coords.lat,
              lng: coords.lng,
            },
            PHOTON_DETAILS_CACHE_TTL_MS,
            PHOTON_DETAILS_CACHE_MAX,
          );
        }
      }
      return cached;
    }

    const url =
      `${baseUrl}/api` +
      `?q=${encodeURIComponent(input)}` +
      `&lat=${DA_NANG_CENTER.lat}` +
      `&lon=${DA_NANG_CENTER.lng}` +
      `&zoom=12` +
      `&location_bias_scale=0.3` +
      `&bbox=${VN_BBOX}` +
      `&limit=8`;

    const data = await this.fetchJson<PhotonPayload>('PHOTON_OSM', url, {
      'User-Agent': 'PhysioGo-API/1.0',
      Accept: 'application/json',
    });
    if (!data || !Array.isArray(data.features)) {
      return {
        provider: 'FALLBACK',
        configured: true,
        items: [],
      };
    }

    const seen = new Set<string>();
    const items: PlaceSuggestionItem[] = [];

    for (let idx = 0; idx < data.features.length; idx += 1) {
      if (items.length >= 8) break;
      const feature = data.features[idx];
      const coords = feature.geometry?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) continue;
      const validCoords = parseValidCoords(coords[1], coords[0]);
      if (!validCoords) {
        continue;
      }
      const { lat, lng } = validCoords;

      const props = feature.properties ?? {};
      if (props.countrycode && props.countrycode.toUpperCase() !== 'VN') {
        continue;
      }

      const streetLine = [props.housenumber, props.street]
        .filter(Boolean)
        .join(' ')
        .trim();
      const label =
        props.name?.trim() ||
        streetLine ||
        props.district?.trim() ||
        props.city?.trim() ||
        '';
      if (!label) continue;

      const districtPart = props.district || props.county || props.locality;
      const cityPart = props.city || props.state;
      const secondaryParts = dedupeParts([
        streetLine && streetLine.toLowerCase() !== label.toLowerCase()
          ? streetLine
          : undefined,
        districtPart,
        cityPart,
      ]).filter((part) => part.toLowerCase() !== label.toLowerCase());
      const secondaryText = secondaryParts.join(', ') || 'Việt Nam';
      const district = dedupeParts([districtPart, cityPart]).join(', ') || label;

      const dedupeKey = `${label.toLowerCase()}|${secondaryText.toLowerCase()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const osmType = props.osm_type ?? 'X';
      const osmId = props.osm_id !== undefined ? String(props.osm_id) : String(idx);
      const placeId = `photon:${osmType}:${osmId}:${lat.toFixed(5)},${lng.toFixed(5)}`;

      const fullLabel =
        secondaryText !== 'Việt Nam' &&
        !label.toLowerCase().includes(secondaryText.toLowerCase())
          ? `${label}, ${secondaryText}`
          : label;

      this.setInCache(
        this.photonDetailsCache,
        placeId,
        {
          placeId,
          label: fullLabel,
          district,
          lat,
          lng,
        },
        PHOTON_DETAILS_CACHE_TTL_MS,
        PHOTON_DETAILS_CACHE_MAX,
      );

      items.push({
        placeId,
        label,
        secondaryText,
        district,
        lat,
        lng,
      });
    }

    const result: PlaceAutocompleteResponse = {
      provider: 'PHOTON_OSM',
      configured: true,
      items,
    };
    this.setInCache(
      this.autocompleteCache,
      cacheKey,
      result,
      AUTOCOMPLETE_CACHE_TTL_MS,
      AUTOCOMPLETE_CACHE_MAX,
    );
    return result;
  }

  private async autocompleteGoong(
    input: string,
    sessionToken?: string,
  ): Promise<PlaceAutocompleteResponse> {
    const apiKey = this.getGoongApiKey();
    const tokenParam = sessionToken?.trim()
      ? `&sessiontoken=${encodeURIComponent(sessionToken.trim())}`
      : '';
    const url =
      `https://rsapi.goong.io/v2/place/autocomplete` +
      `?input=${encodeURIComponent(input)}` +
      `&location=${DA_NANG_CENTER.lat},${DA_NANG_CENTER.lng}` +
      `&radius=50&limit=8&has_deprecated_administrative_unit=true` +
      tokenParam +
      `&api_key=${encodeURIComponent(apiKey)}`;

    const data = await this.fetchJson<GoongAutocompletePayload>('GOONG', url);
    if (data?.status === 'ZERO_RESULTS') {
      return {
        provider: 'GOONG',
        configured: true,
        items: [],
      };
    }
    if (!data || data.status !== 'OK' || !Array.isArray(data.predictions)) {
      return {
        provider: 'FALLBACK',
        configured: true,
        items: [],
      };
    }

    return {
      provider: 'GOONG',
      configured: true,
      items: data.predictions.slice(0, 8).map((p) => {
        this.setInCache(
          this.remoteProviderByPlaceId,
          p.place_id,
          'GOONG',
          REMOTE_PROVIDER_CACHE_TTL_MS,
          REMOTE_PROVIDER_CACHE_MAX,
        );
        const district = extractGoongDistrict(
          p.compound,
          p.deprecated_compound,
        );
        return {
          placeId: p.place_id,
          label: p.structured_formatting?.main_text || p.description,
          secondaryText: p.structured_formatting?.secondary_text || p.description,
          ...(district ? { district } : {}),
        };
      }),
    };
  }

  private async autocompleteGoogle(
    input: string,
    sessionToken?: string,
  ): Promise<PlaceAutocompleteResponse> {
    const apiKey = this.getGoogleApiKey();
    const tokenParam = sessionToken?.trim()
      ? `&sessiontoken=${encodeURIComponent(sessionToken.trim())}`
      : '';
    const url =
      `https://maps.googleapis.com/maps/api/place/autocomplete/json` +
      `?input=${encodeURIComponent(input)}` +
      `&language=vi&components=country:vn` +
      tokenParam +
      `&key=${encodeURIComponent(apiKey)}`;

    const data = await this.fetchJson<GoogleAutocompletePayload>(
      'GOOGLE_PLACES',
      url,
    );
    if (data?.status === 'ZERO_RESULTS') {
      return {
        provider: 'GOOGLE_PLACES',
        configured: true,
        items: [],
      };
    }
    if (!data || data.status !== 'OK' || !Array.isArray(data.predictions)) {
      return {
        provider: 'FALLBACK',
        configured: true,
        items: [],
      };
    }

    return {
      provider: 'GOOGLE_PLACES',
      configured: true,
      items: data.predictions.slice(0, 8).map((p) => {
        this.setInCache(
          this.remoteProviderByPlaceId,
          p.place_id,
          'GOOGLE_PLACES',
          REMOTE_PROVIDER_CACHE_TTL_MS,
          REMOTE_PROVIDER_CACHE_MAX,
        );
        return {
          placeId: p.place_id,
          label: p.structured_formatting?.main_text || p.description,
          secondaryText: p.structured_formatting?.secondary_text || p.description,
        };
      }),
    };
  }

  async details(
    rawPlaceId: string,
    sessionToken?: string,
  ): Promise<PlaceDetailsResponse> {
    const placeId = rawPlaceId.trim();
    if (!placeId) {
      throw new BadRequestException({
        code: 'INVALID_PLACE_ID',
        message: 'Mã địa chỉ không hợp lệ.',
      });
    }

    const chain = this.resolveProviderChain();
    if (chain.length === 0) {
      throw new ServiceUnavailableException({
        code: 'PLACES_NOT_CONFIGURED',
        message: 'Hệ thống chưa cấu hình dịch vụ tìm địa chỉ.',
      });
    }

    if (placeId.startsWith('photon:')) {
      const cached = this.getFromCache(this.photonDetailsCache, placeId);
      if (cached) {
        return cached;
      }
      throw new BadRequestException({
        code: 'PLACE_DETAILS_UNAVAILABLE',
        message: 'Không lấy được tọa độ địa chỉ. Vui lòng chọn quận/huyện.',
      });
    }

    const rememberedProvider = this.getFromCache(
      this.remoteProviderByPlaceId,
      placeId,
    );
    const remoteProvider =
      rememberedProvider && chain.includes(rememberedProvider)
        ? rememberedProvider
        : chain.find((p) => p !== 'PHOTON_OSM');
    if (remoteProvider === 'GOONG') {
      return this.detailsGoong(placeId, sessionToken);
    }
    if (remoteProvider === 'GOOGLE_PLACES') {
      return this.detailsGoogle(placeId, sessionToken);
    }
    throw new BadRequestException({
      code: 'PLACE_DETAILS_UNAVAILABLE',
      message: 'Không lấy được tọa độ địa chỉ. Vui lòng chọn quận/huyện.',
    });
  }

  private async detailsGoong(
    placeId: string,
    sessionToken?: string,
  ): Promise<PlaceDetailsResponse> {
    const apiKey = this.getGoongApiKey();
    const tokenParam = sessionToken?.trim()
      ? `&sessiontoken=${encodeURIComponent(sessionToken.trim())}`
      : '';
    const url =
      `https://rsapi.goong.io/v2/place/detail` +
      `?place_id=${encodeURIComponent(placeId)}` +
      `&has_deprecated_administrative_unit=true` +
      tokenParam +
      `&api_key=${encodeURIComponent(apiKey)}`;

    const data = await this.fetchJson<GoongPlaceDetailsPayload>('GOONG', url);
    const validCoords = parseValidCoords(
      data?.result?.geometry?.location?.lat,
      data?.result?.geometry?.location?.lng,
    );
    if (!data || data.status !== 'OK' || !validCoords) {
      throw new BadRequestException({
        code: 'PLACE_DETAILS_UNAVAILABLE',
        message: 'Không lấy được tọa độ địa chỉ. Vui lòng chọn quận/huyện.',
      });
    }
    const { lat, lng } = validCoords;

    const label = data.result?.formatted_address || placeId;
    const district =
      extractGoongDistrict(
        data.result?.compound,
        data.result?.deprecated_compound,
      ) || label;

    return {
      placeId,
      label,
      district,
      lat,
      lng,
    };
  }

  private async detailsGoogle(
    placeId: string,
    sessionToken?: string,
  ): Promise<PlaceDetailsResponse> {
    const apiKey = this.getGoogleApiKey();
    const tokenParam = sessionToken?.trim()
      ? `&sessiontoken=${encodeURIComponent(sessionToken.trim())}`
      : '';
    const url =
      `https://maps.googleapis.com/maps/api/place/details/json` +
      `?place_id=${encodeURIComponent(placeId)}` +
      `&fields=formatted_address,geometry,address_components` +
      `&language=vi` +
      tokenParam +
      `&key=${encodeURIComponent(apiKey)}`;

    const data = await this.fetchJson<GooglePlaceDetailsPayload>(
      'GOOGLE_PLACES',
      url,
    );
    const validCoords = parseValidCoords(
      data?.result?.geometry?.location?.lat,
      data?.result?.geometry?.location?.lng,
    );
    if (!data || data.status !== 'OK' || !validCoords) {
      throw new BadRequestException({
        code: 'PLACE_DETAILS_UNAVAILABLE',
        message: 'Không lấy được tọa độ địa chỉ. Vui lòng chọn quận/huyện.',
      });
    }
    const { lat, lng } = validCoords;

    const components = data.result?.address_components ?? [];
    const districtPart = components.find((c) =>
      c.types?.includes('administrative_area_level_2'),
    )?.long_name;
    const cityPart = components.find((c) =>
      c.types?.includes('administrative_area_level_1'),
    )?.long_name;
    const label = data.result?.formatted_address || placeId;
    const district =
      [districtPart, cityPart].filter(Boolean).join(', ') || label;

    return {
      placeId,
      label,
      district,
      lat,
      lng,
    };
  }
}
