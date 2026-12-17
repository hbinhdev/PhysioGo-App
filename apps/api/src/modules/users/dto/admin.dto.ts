import { Type } from 'class-transformer';
import {
  IsOptional,
  IsEnum,
  IsInt,
  Min,
  Max,
  IsString,
  MaxLength,
  IsIn,
  MinLength,
  IsUUID,
  Matches,
  IsISO8601,
} from 'class-validator';
import { Role, UserStatus } from '../../auth/entities/user.entity.js';
import { LoginDto } from '../../auth/dto/auth.dto.js';
export class PageDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(1000000) page = 1;
  @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 20;
  @IsOptional() @IsIn(['ASC', 'DESC']) sortOrder: 'ASC' | 'DESC' = 'DESC';
}
export class UsersQuery extends PageDto {
  @IsOptional() @IsEnum(Role) role?: Role;
  @IsOptional() @IsEnum(UserStatus) status?: UserStatus;
  @IsOptional() @IsString() @MaxLength(254) search?: string;
  @IsOptional() @IsIn(['email', 'createdAt']) sortBy: 'email' | 'createdAt' =
    'createdAt';
}
export class AuditQuery extends PageDto {
  @IsOptional() @IsUUID() actorId?: string;
  @IsOptional() @IsUUID() targetId?: string;
  @IsOptional() @IsString() @MaxLength(64) action?: string;
}
export class CreateAdminDto extends LoginDto {
  @MinLength(12) declare password: string;
}
export class ReasonDto {
  @IsString() @Matches(/\S/) @MaxLength(500) reason: string;
}
export class SuspendDto extends ReasonDto {
  @IsISO8601({ strict: true })
  @Matches(/T.*(Z|[+-]\d\d:\d\d)$/)
  suspendedUntil: string;
}
