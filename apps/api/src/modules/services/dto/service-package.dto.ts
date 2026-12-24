import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import type { SpecialtyTier } from '@app/shared';

export class CreateServicePackageDto {
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsIn(['STRETCHING', 'PHYSIOTHERAPY'])
  specialtyTier?: SpecialtyTier;

  @IsInt()
  @Min(15)
  @Max(240)
  durationMinutes: number;

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== undefined && value !== 0)
  @IsInt()
  @Min(10000)
  @Max(10000000)
  clinicPriceVnd?: number | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== undefined && value !== 0)
  @IsInt()
  @Min(10000)
  @Max(10000000)
  homePriceVnd?: number | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateServicePackageDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsIn(['STRETCHING', 'PHYSIOTHERAPY'])
  specialtyTier?: SpecialtyTier;

  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(240)
  durationMinutes?: number;

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== undefined && value !== 0)
  @IsInt()
  @Min(10000)
  @Max(10000000)
  clinicPriceVnd?: number | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== undefined && value !== 0)
  @IsInt()
  @Min(10000)
  @Max(10000000)
  homePriceVnd?: number | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

