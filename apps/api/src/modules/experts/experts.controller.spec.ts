import {
  type INestApplication,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExpertsController } from './experts.controller.js';
import { ExpertsService } from './experts.service.js';
import { PlacesService } from './places.service.js';

describe('ExpertsController (HTTP & metadata)', () => {
  let app: INestApplication;
  const expertsService = {
    searchExperts: vi.fn(),
    getExpertDetail: vi.fn(),
    getAvailabilitySlots: vi.fn(),
    getExpertReviews: vi.fn(),
  };
  const placesService = {
    autocomplete: vi.fn(),
    details: vi.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ExpertsController],
      providers: [
        { provide: ExpertsService, useValue: expertsService },
        { provide: PlacesService, useValue: placesService },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('marks controller as @Public() and sets expected throttle limits', () => {
    const reflector = new Reflector();
    expect(reflector.get<boolean>('public', ExpertsController)).toBe(true);
    const getHandler = (name: keyof ExpertsController) =>
      Object.getOwnPropertyDescriptor(ExpertsController.prototype, name)
        ?.value as object;
    expect(
      Reflect.getMetadata(
        'THROTTLER:LIMITdefault',
        getHandler('searchExperts'),
      ),
    ).toBe(60);
    expect(
      Reflect.getMetadata(
        'THROTTLER:LIMITdefault',
        getHandler('autocompletePlaces'),
      ),
    ).toBe(30);
    expect(
      Reflect.getMetadata(
        'THROTTLER:LIMITdefault',
        getHandler('getPlaceDetails'),
      ),
    ).toBe(30);
  });

  it('returns 200 on valid CLINIC search and rejects unknown query params with 400', async () => {
    expertsService.searchExperts.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 12,
    });

    await request(app.getHttpServer())
      .get('/api/v1/experts?serviceMode=CLINIC')
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/experts?serviceMode=CLINIC&injected=1')
      .expect(400);
    expect(expertsService.searchExperts).toHaveBeenCalledTimes(1);
  });

  it('rejects malformed UUID params and propagates 404 from ExpertsService', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/experts/not-a-uuid')
      .expect(400);

    expertsService.getExpertDetail.mockRejectedValue(
      new NotFoundException({ code: 'EXPERT_NOT_FOUND' }),
    );
    await request(app.getHttpServer())
      .get('/api/v1/experts/550e8400-e29b-41d4-a716-446655440000')
      .expect(404);
  });

  it('rejects whitespace-only input and placeId on places endpoints with 400', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/experts/places/autocomplete?input=%20%20%20')
      .expect(400);
    await request(app.getHttpServer())
      .get('/api/v1/experts/places/details?placeId=%20%20')
      .expect(400);
    expect(placesService.autocomplete).not.toHaveBeenCalled();
    expect(placesService.details).not.toHaveBeenCalled();
  });

  it('rejects array-coerced query numbers instead of treating them as 0', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/experts?serviceMode=CLINIC&minPrice=')
      .expect(200);
    await request(app.getHttpServer())
      .get('/api/v1/experts?serviceMode=CLINIC&minPrice=&minPrice=')
      .expect(400);
  });
});
