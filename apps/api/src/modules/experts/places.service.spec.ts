import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlacesService } from './places.service.js';

function createPlacesService(env: Record<string, string | undefined> = {}) {
  const config = {
    get: vi.fn((key: string) => env[key]),
  } as unknown as ConfigService;
  return new PlacesService(config);
}

function extractCalledUrl(callArg: unknown): string {
  if (typeof callArg === 'string') return callArg;
  if (callArg instanceof URL) return callArg.href;
  if (callArg && typeof callArg === 'object' && 'url' in callArg) {
    const url = (callArg as { url?: unknown }).url;
    if (typeof url === 'string') return url;
  }
  return '';
}

function extractHeaders(
  init: RequestInit | undefined,
): Record<string, string> {
  const out: Record<string, string> = {};
  if (!init?.headers) return out;
  const headers = new Headers(init.headers);
  headers.forEach((value, key) => {
    out[key.toLowerCase()] = value;
  });
  return out;
}

describe('PlacesService (multi-provider backend proxy)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Photon OSM default (zero-key free mode)', () => {
    it('queries Photon biased to Da Nang with Vietnam bbox, omits lang, swaps GeoJSON coords, filters non-VN, caches results, and resolves details from cache', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response(
          JSON.stringify({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                geometry: { type: 'Point', coordinates: [108.2216, 16.0604] },
                properties: {
                  osm_type: 'W',
                  osm_id: 12345,
                  name: 'Đường Nguyễn Văn Linh',
                  street: 'Nguyễn Văn Linh',
                  district: 'Hải Châu',
                  city: 'Đà Nẵng',
                  countrycode: 'VN',
                },
              },
              {
                type: 'Feature',
                geometry: { type: 'Point', coordinates: [100.5, 13.75] },
                properties: {
                  osm_type: 'N',
                  osm_id: 99999,
                  name: 'Bangkok Place',
                  city: 'Bangkok',
                  countrycode: 'TH',
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

      const service = createPlacesService();
      const first = await service.autocomplete('Nguyễn Văn Linh');
      const second = await service.autocomplete('Nguyễn Văn Linh');

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const calledUrl = extractCalledUrl(fetchSpy.mock.calls[0][0]);
      const parsed = new URL(calledUrl);
      expect(parsed.origin + parsed.pathname).toBe(
        'https://photon.komoot.io/api',
      );
      expect(parsed.searchParams.get('q')).toBe('Nguyễn Văn Linh');
      expect(parsed.searchParams.get('lat')).toBe('16.0604');
      expect(parsed.searchParams.get('lon')).toBe('108.2216');
      expect(parsed.searchParams.get('zoom')).toBe('12');
      expect(parsed.searchParams.get('location_bias_scale')).toBe('0.3');
      expect(parsed.searchParams.get('bbox')).toBe('102.1,8.1,109.5,23.4');
      expect(parsed.searchParams.get('limit')).toBe('8');
      expect(parsed.searchParams.has('lang')).toBe(false);

      const headers = extractHeaders(fetchSpy.mock.calls[0][1]);
      expect(headers['user-agent']).toBe('PhysioGo-API/1.0');

      expect(first.provider).toBe('PHOTON_OSM');
      expect(first.configured).toBe(true);
      expect(first.items).toHaveLength(1);

      const item = first.items[0];
      expect(item.placeId).toMatch(/^photon:/);
      expect(item.label).toBe('Đường Nguyễn Văn Linh');
      expect(item.secondaryText).toContain('Hải Châu');
      expect(item.secondaryText).toContain('Đà Nẵng');
      expect(item.district).toBe('Hải Châu, Đà Nẵng');
      expect(item.lat).toBe(16.0604);
      expect(item.lng).toBe(108.2216);
      expect(second).toEqual(first);

      const detail = await service.details(item.placeId);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(detail.placeId).toBe(item.placeId);
      expect(detail.district).toBe('Hải Châu, Đà Nẵng');
      expect(detail.lat).toBe(16.0604);
      expect(detail.lng).toBe(108.2216);
      expect(detail.label).toContain('Đường Nguyễn Văn Linh');

      await expect(service.details('photon:missing')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('skips Photon features with out-of-range coordinates and re-hydrates evicted details cache on autocomplete hit (BUG-14A, BUG-14B)', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response(
          JSON.stringify({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                geometry: { type: 'Point', coordinates: [108.2216, 95] },
                properties: {
                  osm_type: 'W',
                  osm_id: 111,
                  name: 'Invalid Lat Place',
                  city: 'Đà Nẵng',
                  countrycode: 'VN',
                },
              },
              {
                type: 'Feature',
                geometry: { type: 'Point', coordinates: [200, 16.0604] },
                properties: {
                  osm_type: 'W',
                  osm_id: 222,
                  name: 'Invalid Lng Place',
                  city: 'Đà Nẵng',
                  countrycode: 'VN',
                },
              },
              {
                type: 'Feature',
                geometry: { type: 'Point', coordinates: [108.2216, 16.0604] },
                properties: {
                  osm_type: 'W',
                  osm_id: 333,
                  name: 'Bạch Đằng',
                  district: 'Hải Châu',
                  city: 'Đà Nẵng',
                  countrycode: 'VN',
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

      const service = createPlacesService();
      const first = await service.autocomplete('Bạch Đằng');
      expect(first.items).toHaveLength(1);
      expect(first.items[0].label).toBe('Bạch Đằng');

      // Simulate eviction of photonDetailsCache while autocompleteCache is still warm
      (
        service as unknown as { photonDetailsCache: Map<string, unknown> }
      ).photonDetailsCache.clear();

      const second = await service.autocomplete('Bạch Đằng');
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(second.items).toHaveLength(1);

      const detail = await service.details(second.items[0].placeId);
      expect(detail.lat).toBe(16.0604);
      expect(detail.lng).toBe(108.2216);
    });
  });

  describe('Goong Maps V2 priority', () => {
    it('prefers GOONG_API_KEY over GOOGLE_MAPS_API_KEY in auto mode, never leaks key, and resolves details', async () => {
      const goongKey = 'test-secret-goong-key';
      const googleKey = 'test-secret-google-key';
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              status: 'OK',
              predictions: [
                {
                  place_id: 'goong-pid-1',
                  description: '112 Nguyễn Văn Linh, Hải Châu, Đà Nẵng',
                  structured_formatting: {
                    main_text: '112 Nguyễn Văn Linh',
                    secondary_text: 'Hải Châu, Đà Nẵng',
                  },
                  deprecated_compound: {
                    commune: 'Nam Dương',
                    district: 'Hải Châu',
                    province: 'Đà Nẵng',
                  },
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              status: 'OK',
              result: {
                formatted_address: '112 Nguyễn Văn Linh, Hải Châu, Đà Nẵng',
                geometry: { location: { lat: 16.0604, lng: 108.2216 } },
                compound: {
                  commune: 'Hải Châu',
                  province: 'Đà Nẵng',
                },
                deprecated_compound: {
                  commune: 'Nam Dương',
                  district: 'Hải Châu',
                  province: 'Đà Nẵng',
                },
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ status: 'ZERO_RESULTS', result: {} }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );

      const service = createPlacesService({
        PLACES_PROVIDER: 'auto',
        GOONG_API_KEY: goongKey,
        GOOGLE_MAPS_API_KEY: googleKey,
      });

      const autoRes = await service.autocomplete('112 Nguyễn Văn Linh', 'tok-g');
      const autoUrl = new URL(extractCalledUrl(fetchSpy.mock.calls[0][0]));
      expect(autoUrl.origin + autoUrl.pathname).toBe(
        'https://rsapi.goong.io/v2/place/autocomplete',
      );
      expect(autoUrl.searchParams.get('api_key')).toBe(goongKey);
      expect(autoUrl.searchParams.get('input')).toBe('112 Nguyễn Văn Linh');
      expect(autoUrl.searchParams.get('location')).toBe('16.0604,108.2216');
      expect(autoUrl.searchParams.get('radius')).toBe('50');
      expect(autoUrl.searchParams.get('limit')).toBe('8');
      expect(autoUrl.searchParams.get('has_deprecated_administrative_unit')).toBe(
        'true',
      );
      expect(autoUrl.searchParams.get('sessiontoken')).toBe('tok-g');

      expect(autoRes).toEqual({
        provider: 'GOONG',
        configured: true,
        items: [
          {
            placeId: 'goong-pid-1',
            label: '112 Nguyễn Văn Linh',
            secondaryText: 'Hải Châu, Đà Nẵng',
            district: 'Hải Châu, Đà Nẵng',
          },
        ],
      });
      expect(JSON.stringify(autoRes)).not.toContain(goongKey);
      expect(JSON.stringify(autoRes)).not.toContain(googleKey);

      const detail = await service.details('goong-pid-1', 'tok-g');
      const detailUrl = new URL(extractCalledUrl(fetchSpy.mock.calls[1][0]));
      expect(detailUrl.origin + detailUrl.pathname).toBe(
        'https://rsapi.goong.io/v2/place/detail',
      );
      expect(detailUrl.searchParams.get('has_deprecated_administrative_unit')).toBe(
        'true',
      );
      expect(detailUrl.searchParams.get('api_key')).toBe(goongKey);
      expect(detailUrl.searchParams.get('place_id')).toBe('goong-pid-1');
      expect(detailUrl.searchParams.get('sessiontoken')).toBe('tok-g');

      expect(detail).toEqual({
        placeId: 'goong-pid-1',
        label: '112 Nguyễn Văn Linh, Hải Châu, Đà Nẵng',
        district: 'Hải Châu, Đà Nẵng',
        lat: 16.0604,
        lng: 108.2216,
      });
      expect(JSON.stringify(detail)).not.toContain(goongKey);

      await expect(service.details('bad-goong-pid')).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('Google Places fallback', () => {
    it('uses Google Places when GOOGLE_MAPS_API_KEY is set and GOONG_API_KEY is absent', async () => {
      const secretKey = 'test-secret-maps-key';
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              status: 'OK',
              predictions: [
                {
                  place_id: 'pid-1',
                  description: '112 Nguyễn Văn Linh, Hải Châu, Đà Nẵng',
                  structured_formatting: {
                    main_text: '112 Nguyễn Văn Linh',
                    secondary_text: 'Hải Châu, Đà Nẵng',
                  },
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              status: 'OK',
              result: {
                formatted_address: '112 Nguyễn Văn Linh, Hải Châu, Đà Nẵng',
                geometry: { location: { lat: 16.0604, lng: 108.2216 } },
                address_components: [
                  {
                    long_name: 'Hải Châu',
                    types: ['administrative_area_level_2'],
                  },
                  {
                    long_name: 'Đà Nẵng',
                    types: ['administrative_area_level_1'],
                  },
                ],
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ status: 'ZERO_RESULTS', result: {} }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );

      const service = createPlacesService({ GOOGLE_MAPS_API_KEY: secretKey });
      const res = await service.autocomplete('112 Nguyễn Văn Linh', 'tok-1');

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const calledUrl = extractCalledUrl(fetchSpy.mock.calls[0][0]);
      expect(calledUrl).toContain('sessiontoken=tok-1');
      expect(calledUrl).toContain(`key=${secretKey}`);

      expect(res).toEqual({
        provider: 'GOOGLE_PLACES',
        configured: true,
        items: [
          {
            placeId: 'pid-1',
            label: '112 Nguyễn Văn Linh',
            secondaryText: 'Hải Châu, Đà Nẵng',
          },
        ],
      });
      expect(JSON.stringify(res)).not.toContain(secretKey);

      const detail = await service.details('pid-1', 'tok-1');
      expect(detail).toEqual({
        placeId: 'pid-1',
        label: '112 Nguyễn Văn Linh, Hải Châu, Đà Nẵng',
        district: 'Hải Châu, Đà Nẵng',
        lat: 16.0604,
        lng: 108.2216,
      });
      expect(JSON.stringify(detail)).not.toContain(secretKey);

      await expect(service.details('bad-pid')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('rejects out-of-range coordinates from Goong and Google details responses (BUG-14A)', async () => {
      vi.spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              status: 'OK',
              result: {
                formatted_address: 'Bad Goong',
                geometry: { location: { lat: 95, lng: 108.2216 } },
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              status: 'OK',
              result: {
                formatted_address: 'Bad Google',
                geometry: { location: { lat: 16.0604, lng: -181 } },
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );

      const goongService = createPlacesService({ GOONG_API_KEY: 'goong-key' });
      await expect(goongService.details('goong-bad-coord')).rejects.toThrow(
        BadRequestException,
      );

      const googleService = createPlacesService({
        GOOGLE_MAPS_API_KEY: 'google-key',
      });
      await expect(googleService.details('google-bad-coord')).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('Disabled and upstream failures', () => {
    it('returns FALLBACK with configured=false when PLACES_PROVIDER=off', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch');
      const service = createPlacesService({ PLACES_PROVIDER: 'off' });

      const res = await service.autocomplete('Hải Châu');
      expect(res).toEqual({
        provider: 'FALLBACK',
        configured: false,
        items: [],
      });
      expect(fetchSpy).not.toHaveBeenCalled();

      await expect(service.details('place-123')).rejects.toThrow(
        ServiceUnavailableException,
      );
      await expect(
        service.details('photon:W:123:16.06,108.22'),
      ).rejects.toThrow(ServiceUnavailableException);
    });

    it('rejects whitespace-only placeId with 400 INVALID_PLACE_ID without calling fetch (BUG-1B)', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch');
      const service = createPlacesService({ GOONG_API_KEY: 'goong-key' });

      try {
        await service.details('   ');
        expect.fail('Expected BadRequestException');
      } catch (err) {
        expect(err).toBeInstanceOf(BadRequestException);
        const body = (err as BadRequestException).getResponse() as {
          code?: string;
        };
        expect(body.code).toBe('INVALID_PLACE_ID');
      }
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('preserves GOONG and GOOGLE_PLACES provider on ZERO_RESULTS instead of downgrading to FALLBACK (BUG-1C)', async () => {
      vi.spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ status: 'ZERO_RESULTS', predictions: [] }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ status: 'ZERO_RESULTS', predictions: [] }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );

      const goongService = createPlacesService({ GOONG_API_KEY: 'goong-key' });
      const goongRes = await goongService.autocomplete('zzzz-none');
      expect(goongRes).toEqual({
        provider: 'GOONG',
        configured: true,
        items: [],
      });

      const googleService = createPlacesService({
        GOOGLE_MAPS_API_KEY: 'google-key',
      });
      const googleRes = await googleService.autocomplete('zzzz-none');
      expect(googleRes).toEqual({
        provider: 'GOOGLE_PLACES',
        configured: true,
        items: [],
      });
    });

    it('falls back safely when upstream network fails for Photon, Goong, or Google', async () => {
      vi.spyOn(globalThis, 'fetch').mockRejectedValue(
        new Error('Network down'),
      );

      for (const env of [
        {},
        { GOONG_API_KEY: 'goong-key' },
        { GOOGLE_MAPS_API_KEY: 'google-key' },
      ]) {
        const service = createPlacesService(env);
        const res = await service.autocomplete('Hải Châu');
        expect(res).toEqual({
          provider: 'FALLBACK',
          configured: true,
          items: [],
        });
      }
    });

    it('fails over at runtime in auto mode from failing GOONG to PHOTON_OSM', async () => {
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(new Response('Server error', { status: 500 }))
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              type: 'FeatureCollection',
              features: [
                {
                  type: 'Feature',
                  geometry: { type: 'Point', coordinates: [108.2216, 16.0604] },
                  properties: {
                    osm_type: 'W',
                    osm_id: 777,
                    name: 'Nguyễn Văn Linh',
                    district: 'Hải Châu',
                    city: 'Đà Nẵng',
                    countrycode: 'VN',
                  },
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );

      const service = createPlacesService({
        PLACES_PROVIDER: 'auto',
        GOONG_API_KEY: 'goong-key',
      });
      const res = await service.autocomplete('Nguyễn Văn Linh');

      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(extractCalledUrl(fetchSpy.mock.calls[0][0])).toContain(
        'rsapi.goong.io',
      );
      expect(extractCalledUrl(fetchSpy.mock.calls[1][0])).toContain(
        'photon.komoot.io',
      );
      expect(res.provider).toBe('PHOTON_OSM');
      expect(res.configured).toBe(true);
      expect(res.items).toHaveLength(1);
      expect(res.items[0].label).toBe('Nguyễn Văn Linh');
    });

    it('does not forward a Goong placeId to Google Places when Goong details fails transiently', async () => {
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(new Response('Upstream down', { status: 500 }));

      const service = createPlacesService({
        PLACES_PROVIDER: 'auto',
        GOONG_API_KEY: 'goong-key',
        GOOGLE_MAPS_API_KEY: 'google-key',
      });

      await expect(service.details('goong-only-place-id')).rejects.toThrow(
        BadRequestException,
      );
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(extractCalledUrl(fetchSpy.mock.calls[0][0])).toContain(
        'rsapi.goong.io',
      );
    });

    it('routes details to GOOGLE_PLACES after GOONG autocomplete fails over to Google in auto mode', async () => {
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(new Response('Goong error', { status: 500 }))
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              status: 'OK',
              predictions: [
                {
                  place_id: 'google-failover-pid',
                  description: '112 Nguyễn Văn Linh, Hải Châu, Đà Nẵng',
                  structured_formatting: {
                    main_text: '112 Nguyễn Văn Linh',
                    secondary_text: 'Hải Châu, Đà Nẵng',
                  },
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              status: 'OK',
              result: {
                formatted_address: '112 Nguyễn Văn Linh, Hải Châu, Đà Nẵng',
                geometry: { location: { lat: 16.0604, lng: 108.2216 } },
                address_components: [
                  {
                    long_name: 'Hải Châu',
                    types: ['administrative_area_level_2'],
                  },
                  {
                    long_name: 'Đà Nẵng',
                    types: ['administrative_area_level_1'],
                  },
                ],
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );

      const service = createPlacesService({
        PLACES_PROVIDER: 'auto',
        GOONG_API_KEY: 'goong-key',
        GOOGLE_MAPS_API_KEY: 'google-key',
      });

      const autoRes = await service.autocomplete('112 Nguyễn Văn Linh', 'tok-fo');
      expect(autoRes.provider).toBe('GOOGLE_PLACES');
      expect(autoRes.items[0].placeId).toBe('google-failover-pid');

      const detailRes = await service.details('google-failover-pid', 'tok-fo');
      expect(fetchSpy).toHaveBeenCalledTimes(3);
      expect(extractCalledUrl(fetchSpy.mock.calls[2][0])).toContain(
        'maps.googleapis.com/maps/api/place/details/json',
      );
      expect(detailRes).toEqual({
        placeId: 'google-failover-pid',
        label: '112 Nguyễn Văn Linh, Hải Châu, Đà Nẵng',
        district: 'Hải Châu, Đà Nẵng',
        lat: 16.0604,
        lng: 108.2216,
      });
    });
  });
});
