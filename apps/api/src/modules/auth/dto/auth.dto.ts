import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Role } from '../entities/user.entity.js';
export class LoginDto {
  @IsEmail() @MaxLength(254) email: string;
  @IsString() @MaxLength(128) password: string;
}
export class RegisterDto {
  @IsEmail() @MaxLength(254) email: string;
  @IsString() @MinLength(8) @MaxLength(128) password: string;
  @IsOptional() @IsIn([Role.Client, Role.Expert]) role?:
    | Role.Client
    | Role.Expert;
}

export class FirebaseLoginDto {
  @IsString() @MinLength(20) @MaxLength(4096) idToken: string;
  @IsOptional() @IsIn([Role.Client, Role.Expert]) role?:
    | Role.Client
    | Role.Expert;
}

export class CreateStaffDto extends LoginDto {
  @MinLength(12) declare password: string;
  @IsIn([Role.Technician, Role.Receptionist]) role:
    | Role.Technician
    | Role.Receptionist;
}

export class StatusDto {
  @IsBoolean() active: boolean;
}
export class ChangePasswordDto {
  @IsString() @MaxLength(128) currentPassword: string;
  @IsString() @MinLength(12) @MaxLength(128) newPassword: string;
}

export class OtpDto {
  @IsUUID('4') challengeId: string;
  @IsString() @Matches(/^[0-9]{6}$/) code: string;
}

export class ResendOtpDto {
  @IsUUID('4') challengeId: string;
}

export class RefreshTokenDto {
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  refreshToken?: string;
}
