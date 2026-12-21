import {
  Injectable,
  ServiceUnavailableException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';
import { randomUUID } from 'node:crypto';
@Injectable()
export class DocumentStorage {
  private readonly logger = new Logger(DocumentStorage.name);
  private ready: boolean;
  constructor(config: ConfigService) {
    const cloud_name = config.get<string>('CLOUDINARY_CLOUD_NAME'),
      api_key = config.get<string>('CLOUDINARY_API_KEY'),
      api_secret = config.get<string>('CLOUDINARY_API_SECRET');
    this.ready = !!(cloud_name && api_key && api_secret);
    if (!this.ready && config.get('NODE_ENV') === 'production')
      throw new Error('Missing Cloudinary credentials');
    if (this.ready)
      cloudinary.config({ cloud_name, api_key, api_secret, secure: true });
  }
  async upload(bytes: Buffer, mime: string) {
    if (!this.ready)
      throw new ServiceUnavailableException('IMAGE_STORAGE_UNAVAILABLE');
    const publicId = 'physiogo/provider-documents/' + randomUUID();
    try {
      await new Promise<void>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            public_id: publicId,
            type: 'authenticated',
            resource_type: 'image',
            allowed_formats: ['jpg', 'png'],
            overwrite: false,
            timeout: 20000,
          },
          (err, result) => {
            if (
              err ||
              !result ||
              result.public_id !== publicId ||
              result.type !== 'authenticated' ||
              result.format !== (mime === 'image/png' ? 'png' : 'jpg')
            )
              reject(new Error('Upload failed'));
            else resolve();
          },
        );
        stream.on('error', reject);
        stream.end(bytes);
      });
      return publicId;
    } catch {
      await this.remove(publicId);
      throw new ServiceUnavailableException('IMAGE_UPLOAD_FAILED');
    }
  }
  async remove(publicId: string) {
    try {
      const result: { result: string } = await cloudinary.uploader.destroy(
        publicId,
        {
          type: 'authenticated',
          resource_type: 'image',
          invalidate: true,
        },
      );
      if (!['ok', 'not found'].includes(result.result)) throw new Error();
      return true;
    } catch {
      this.logger.error('Cloudinary cleanup required for ' + publicId);
      return false;
    }
  }
  async download(publicId: string) {
    if (!this.ready)
      throw new ServiceUnavailableException('IMAGE_STORAGE_UNAVAILABLE');
    try {
      const url = cloudinary.url(publicId, {
        resource_type: 'image',
        type: 'authenticated',
        secure: true,
        sign_url: true,
      });
      const response = await fetch(url, {
        signal: AbortSignal.timeout(15000),
        redirect: 'error',
      });
      if (!response.ok) throw new Error();
      return Buffer.from(await response.arrayBuffer());
    } catch {
      throw new ServiceUnavailableException('IMAGE_READ_FAILED');
    }
  }
}
