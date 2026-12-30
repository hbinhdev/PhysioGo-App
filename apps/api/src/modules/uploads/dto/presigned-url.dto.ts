import { IsIn, IsInt, Max, Min } from 'class-validator';

export const ALLOWED_UPLOAD_CATEGORIES = [
  'avatar',
  'id_card_front',
  'id_card_back',
  'credential',
  'check_in',
] as const;

export const ALLOWED_CONTENT_TYPES = [
  'image/jpeg',
  'image/png',
  'application/pdf',
] as const;

export class PresignedUrlDto {
  @IsIn(ALLOWED_UPLOAD_CATEGORIES)
  category: (typeof ALLOWED_UPLOAD_CATEGORIES)[number];

  @IsIn(ALLOWED_CONTENT_TYPES)
  contentType: (typeof ALLOWED_CONTENT_TYPES)[number];

  @IsInt()
  @Min(1)
  @Max(5 * 1024 * 1024)
  fileSizeBytes: number;
}

