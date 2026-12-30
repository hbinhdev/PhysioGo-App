import { createHash, randomUUID } from 'node:crypto';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { v2 as cloudinary } from 'cloudinary';
import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { PresignedUrlDto } from './dto/presigned-url.dto.js';

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'application/pdf': 'pdf',
};

@Injectable()
export class UploadsService {
  private client: S3Client | null = null;

  constructor(private readonly config: ConfigService) {}

  private getClient(): S3Client {
    if (this.client) return this.client;

    const accessKeyId = this.config.get<string>('S3_ACCESS_KEY_ID');
    const secretAccessKey = this.config.get<string>('S3_SECRET_ACCESS_KEY');
    const endpoint = this.config.get<string>('S3_ENDPOINT');
    const region = this.config.get<string>('S3_REGION', 'auto');

    if (!accessKeyId || !secretAccessKey) {
      throw new ServiceUnavailableException(
        'S3 / Cloudflare R2 storage is not configured on the server',
      );
    }

    this.client = new S3Client({
      region,
      ...(endpoint ? { endpoint } : {}),
      credentials: { accessKeyId, secretAccessKey },
    });
    return this.client;
  }

  async createPresignedUrl(userId: string, dto: PresignedUrlDto) {
    if (
      dto.category !== 'credential' &&
      dto.contentType === 'application/pdf'
    ) {
      throw new BadRequestException(
        'Only credential documents support PDF; avatars and ID cards must be JPG or PNG',
      );
    }

    const isPrivate =
      dto.category !== 'avatar' && dto.category !== 'check_in';
    const cloudName = this.config.get<string>('CLOUDINARY_CLOUD_NAME');
    const cloudKey = this.config.get<string>('CLOUDINARY_API_KEY');
    const cloudSecret = this.config.get<string>('CLOUDINARY_API_SECRET');

    if (cloudName && cloudKey && cloudSecret) {
      const folder = `${isPrivate ? 'physiogo/private' : 'physiogo/public'}/${dto.category}/${userId}`;
      const publicId = randomUUID();
      const timestamp = Math.floor(Date.now() / 1000);
      const type = isPrivate ? 'authenticated' : 'upload';
      const toSign = `folder=${folder}&public_id=${publicId}&timestamp=${timestamp}&type=${type}${cloudSecret}`;
      const signature = createHash('sha1').update(toSign).digest('hex');

      return {
        provider: 'cloudinary' as const,
        uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`,
        key: `${folder}/${publicId}`,
        bucket: cloudName,
        isPrivate,
        expiresIn: 3600,
        fields: {
          api_key: cloudKey,
          timestamp: String(timestamp),
          signature,
          folder,
          public_id: publicId,
          type,
        },
      };
    }

    const bucket = isPrivate
      ? this.config.get<string>('S3_PRIVATE_BUCKET')
      : this.config.get<string>('S3_PUBLIC_BUCKET');

    if (!bucket) {
      throw new ServiceUnavailableException(
        'Target S3 / R2 bucket is not configured',
      );
    }

    const ext = EXT_BY_MIME[dto.contentType];
    const key = `${isPrivate ? 'private' : 'public'}/${dto.category}/${userId}/${randomUUID()}.${ext}`;

    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      ContentType: dto.contentType,
      ContentLength: dto.fileSizeBytes,
    });

    const uploadUrl = await getSignedUrl(this.getClient(), command, {
      expiresIn: 300,
    });

    return {
      uploadUrl,
      key,
      bucket,
      isPrivate,
      expiresIn: 300,
    };
  }

  getSignedReadUrl(key: string): string | null {
    if (!key) return null;
    if (key.startsWith('http://') || key.startsWith('https://')) return key;
    if (key.startsWith('local-dev://')) return null;

    const cloudName = this.config.get<string>('CLOUDINARY_CLOUD_NAME');
    const apiKey = this.config.get<string>('CLOUDINARY_API_KEY');
    const apiSecret = this.config.get<string>('CLOUDINARY_API_SECRET');
    if (!cloudName || !apiKey || !apiSecret) return null;

    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });

    const isPrivate = key.includes('/private/');
    return cloudinary.url(key, {
      type: isPrivate ? 'authenticated' : 'upload',
      sign_url: isPrivate,
      secure: true,
    });
  }
}

