import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import type {
  CompleteProfileRequest,
  ExpertCredentialInput,
  ExpertProfileInput,
  Gender,
  ServiceMode,
  SpecialtyTier,
} from '@app/shared';

export class ExpertCredentialDto implements ExpertCredentialInput {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  fileKey?: string;
}

export class ExpertProfileDto implements ExpertProfileInput {
  @IsIn(['STRETCHING', 'PHYSIOTHERAPY'])
  specialtyTier: SpecialtyTier;

  @IsInt()
  @Min(0)
  @Max(60)
  yearsOfExperience: number;

  @IsIn(['HOME', 'CLINIC', 'BOTH'])
  serviceMode: ServiceMode;

  @IsString()
  @MinLength(9)
  @MaxLength(20)
  idCardNumber: string;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  idCardFrontKey: string;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  idCardBackKey: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  bio?: string;

  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  baseLat?: number;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  baseLng?: number;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  baseAddress?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  clinicAddress?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  clinicDistrict?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  district?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => ExpertCredentialDto)
  credentials: ExpertCredentialDto[];
}

export class CompleteProfileDto implements CompleteProfileRequest {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName: string;

  @IsString()
  @Matches(/^(0|\+84)[0-9]{8,10}$/, {
    message: 'Invalid Vietnamese phone number',
  })
  phone: string;

  @IsIn(['MALE', 'FEMALE', 'OTHER'])
  gender: Gender;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  avatarUrl?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  district?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  careGoals?: string[];

  @IsOptional()
  @ValidateNested()
  @Type(() => ExpertProfileDto)
  expertProfile?: ExpertProfileDto;
}

