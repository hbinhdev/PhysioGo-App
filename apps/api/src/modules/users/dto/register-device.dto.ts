import { IsEnum, IsString, MaxLength, MinLength } from 'class-validator';
import { DeviceType } from '../entities/user-device.entity.js';

export class RegisterDeviceDto {
  @IsString()
  @MinLength(16)
  @MaxLength(4096)
  fcmToken: string;

  @IsEnum(DeviceType)
  deviceType: DeviceType;
}

