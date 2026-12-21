import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import { UploadsService } from './uploads.service.js';

describe('UploadsService', () => {
  const configuredConfig = {
    get: vi.fn((key: string, fallback?: string) => {
      const map: Record<string, string> = {
        S3_ACCESS_KEY_ID: 'test-key',
        S3_SECRET_ACCESS_KEY: 'test-secret',
        S3_REGION: 'auto',
        S3_PUBLIC_BUCKET: 'public-bucket',
        S3_PRIVATE_BUCKET: 'private-bucket',
      };
      return map[key] ?? fallback;
    }),
  } as unknown as ConfigService;

  it.each(['avatar', 'id_card_front', 'id_card_back'] as const)(
    'rejects PDF upload for %s',
    async (category) => {
      const service = new UploadsService(configuredConfig);
      await expect(
        service.createPresignedUrl('u-1', {
          category,
          contentType: 'application/pdf',
          fileSizeBytes: 1024,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    },
  );

  it('throws 503 when S3 credentials or bucket name are missing', async () => {
    const emptyConfig = {
      get: vi.fn((_k: string, fallback?: string) => fallback),
    } as unknown as ConfigService;

    const service = new UploadsService(emptyConfig);
    await expect(
      service.createPresignedUrl('u-1', {
        category: 'credential',
        contentType: 'application/pdf',
        fileSizeBytes: 2048,
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);

    const noBucketConfig = {
      get: vi.fn((key: string, fallback?: string) => {
        if (key === 'S3_ACCESS_KEY_ID') return 'k';
        if (key === 'S3_SECRET_ACCESS_KEY') return 's';
        return fallback;
      }),
    } as unknown as ConfigService;

    await expect(
      new UploadsService(noBucketConfig).createPresignedUrl('u-1', {
        category: 'avatar',
        contentType: 'image/png',
        fileSizeBytes: 1024,
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it.each(['id_card_front', 'id_card_back', 'credential'] as const)(
    'routes %s to private bucket with private/ prefix',
    async (category) => {
      const service = new UploadsService(configuredConfig);
      const res = await service.createPresignedUrl('u-1', {
        category,
        contentType: 'image/png',
        fileSizeBytes: 2048,
      });

      expect(res.isPrivate).toBe(true);
      expect(res.bucket).toBe('private-bucket');
      expect(res.key).toMatch(new RegExp(`^private/${category}/u-1/.*\\.png$`));
      expect(res.expiresIn).toBe(300);
      expect(res.uploadUrl).toContain('private-bucket');
    },
  );

  it('routes avatar to public bucket with public/ prefix', async () => {
    const service = new UploadsService(configuredConfig);
    const avatar = await service.createPresignedUrl('u-1', {
      category: 'avatar',
      contentType: 'image/jpeg',
      fileSizeBytes: 1024,
    });

    expect(avatar.isPrivate).toBe(false);
    expect(avatar.bucket).toBe('public-bucket');
    expect(avatar.key).toMatch(/^public\/avatar\/u-1\/.*\.jpg$/);
    expect(avatar.uploadUrl).toContain('public-bucket');
  });

  const cloudConfig = {
    get: vi.fn((key: string, fallback?: string) => {
      const map: Record<string, string> = {
        CLOUDINARY_CLOUD_NAME: 'demo-cloud',
        CLOUDINARY_API_KEY: '123456',
        CLOUDINARY_API_SECRET: 'super-secret',
      };
      return map[key] ?? fallback;
    }),
  } as unknown as ConfigService;

  it('generates signed authenticated Cloudinary upload for private docs', async () => {
    const service = new UploadsService(cloudConfig);
    const res = await service.createPresignedUrl('u-1', {
      category: 'id_card_front',
      contentType: 'image/jpeg',
      fileSizeBytes: 2048,
    });

    expect(res).toMatchObject({
      provider: 'cloudinary',
      bucket: 'demo-cloud',
      isPrivate: true,
      uploadUrl: 'https://api.cloudinary.com/v1_1/demo-cloud/auto/upload',
    });
    expect('fields' in res && res.fields.type).toBe('authenticated');
    expect('fields' in res && res.fields.folder).toBe(
      'physiogo/private/id_card_front/u-1',
    );
    expect('fields' in res && res.fields.signature).toMatch(/^[a-f0-9]{40}$/);
  });

  it('generates public Cloudinary upload for avatar', async () => {
    const service = new UploadsService(cloudConfig);
    const res = await service.createPresignedUrl('u-1', {
      category: 'avatar',
      contentType: 'image/png',
      fileSizeBytes: 1024,
    });

    expect(res).toMatchObject({
      provider: 'cloudinary',
      isPrivate: false,
    });
    expect('fields' in res && res.fields.type).toBe('upload');
  });
});
