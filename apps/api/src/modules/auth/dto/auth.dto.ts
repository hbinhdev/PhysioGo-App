import { IsUUID, Matches } from 'class-validator';
import {
  IsEmail,
  IsString,
  MaxLength,
  MinLength,
  IsIn,
  IsBoolean,
} from 'class-validator';
import { Role } from '../entities/user.entity.js';
export class LoginDto {
  @IsEmail() @MaxLength(254) email: string;
  @IsString() @MaxLength(128) password: string;
}
export class CreateStaffDto extends LoginDto {
  @MinLength(12) declare password: string;
  @IsIn([Role.Technician, Role.Receptionist]) role:
    Role.Technician | Role.Receptionist;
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
