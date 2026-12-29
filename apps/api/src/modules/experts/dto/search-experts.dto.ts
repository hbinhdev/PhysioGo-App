import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type {
  BookingServiceMode,
  ExpertSortBy,
  Gender,
  SpecialtyTier,
} from '@app/shared';

function toOptionalNumber({ value }: { value: unknown }): unknown {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') return undefined;
    return Number(trimmed);
  }
  if (typeof value === 'number') return value;
  return value;
}

export class SearchExpertsQueryDto {
  @IsIn(['HOME', 'CLINIC'])
  serviceMode: BookingServiceMode;

  @IsOptional()
  @IsIn(['STRETCHING', 'PHYSIOTHERAPY'])
  specialtyTier?: SpecialtyTier;

  @IsOptional()
  @IsIn(['MALE', 'FEMALE', 'OTHER'])
  gender?: Gender;

  @IsOptional()
  @Transform(toOptionalNumber)
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  minPrice?: number;

  @IsOptional()
  @Transform(toOptionalNumber)
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  maxPrice?: number;

  @IsOptional()
  @Transform(toOptionalNumber)
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat?: number;

  @IsOptional()
  @Transform(toOptionalNumber)
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng?: number;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  district?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;

  @IsOptional()
  @IsIn(['DISTANCE', 'PRICE_ASC', 'PRICE_DESC', 'RATING_DESC'])
  sortBy?: ExpertSortBy;

  @IsOptional()
  @Transform(toOptionalNumber)
  @IsInt()
  @Min(1)
  @Max(1000)
  page?: number = 1;

  @IsOptional()
  @Transform(toOptionalNumber)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number = 12;
}

export class ExpertDetailQueryDto {
  @IsOptional()
  @Transform(toOptionalNumber)
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat?: number;

  @IsOptional()
  @Transform(toOptionalNumber)
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng?: number;
}

export class AvailabilitySlotsQueryDto {
  @IsString()
  @MaxLength(20)
  date: string;

  @IsIn(['HOME', 'CLINIC'])
  serviceMode: BookingServiceMode;

  @IsUUID()
  packageId: string;
}

export class ReviewsQueryDto {
  @IsOptional()
  @Transform(toOptionalNumber)
  @IsInt()
  @Min(1)
  @Max(1000)
  page?: number = 1;

  @IsOptional()
  @Transform(toOptionalNumber)
  @IsInt()
  @Min(1)
  @Max(30)
  limit?: number = 10;
}
