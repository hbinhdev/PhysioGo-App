import { LoginDto } from '../../auth/dto/auth.dto.js';
import { MinLength } from 'class-validator';
import { Type } from 'class-transformer';
import {
  IsUUID,
  IsString,
  IsIn,
  IsOptional,
  MaxLength,
  Matches,
  IsInt,
  Min,
  Max,
  ArrayUnique,
  ArrayMinSize,
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsISO8601,
} from 'class-validator';
const kinds = [
  'IDENTITY_FRONT',
  'IDENTITY_BACK',
  'BUSINESS_LICENSE',
  'CERTIFICATE',
];
export class CursorDto {
  @IsOptional() @IsUUID('4') after?: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 20;
}
export class ProviderQuery extends CursorDto {
  @IsOptional() @IsString() @MaxLength(120) search?: string;
  @IsOptional() @IsIn(['INDIVIDUAL', 'BUSINESS']) type?: string;
  @IsOptional() @IsIn(['ACTIVE', 'PAUSED', 'SUSPENDED']) operation?: string;
  @IsOptional()
  @IsIn([
    'DRAFT',
    'PENDING',
    'IN_REVIEW',
    'NEEDS_UPDATE',
    'APPROVED',
    'REJECTED',
  ])
  status?: string;
}
export class SpecialtyDto {
  @IsString() @Matches(/\S/) @MaxLength(100) name: string;
  @IsBoolean() requiresCertificate: boolean;
}
export class ProfileDto {
  @IsString() @Matches(/\S/) @MaxLength(120) displayName: string;
  @IsIn(['INDIVIDUAL', 'BUSINESS']) type: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(15)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  specialtyIds: string[];
}
export class CreateProviderDto extends ProfileDto {
  @IsUUID('4') userId: string;
}
export class VersionDto {
  @Type(() => Number) @IsInt() @Min(1) version: number;
}
export class UploadDto extends VersionDto {
  @IsOptional() @IsUUID('4') replaceDocumentId?: string;
  @IsIn(kinds) kind: string;
  @IsOptional() @IsUUID('4') specialtyId?: string;
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(/T.*(Z|[+-]\d\d:\d\d)$/)
  expiresAt?: string;
}
export class DecisionDto extends VersionDto {
  @IsString() @Matches(/\S/) @MaxLength(500) reason: string;
}
export class UpdateRequestDto extends DecisionDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsIn(kinds, { each: true })
  requiredDocuments: string[];
}
export class ApprovalDto extends VersionDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(15)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  approvedSpecialtyIds: string[];
  @IsOptional() @IsString() @MaxLength(500) internalNote?: string;
}
export interface EvidenceFile {
  buffer: Buffer;
}

export class ProviderAccountDto extends LoginDto {
  @MinLength(12) declare password: string;
}
