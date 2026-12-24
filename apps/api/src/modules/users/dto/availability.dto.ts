import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import type {
  ServiceMode,
  UpdateAvailabilityRequest,
  WeeklyScheduleSlot,
} from '@app/shared';

export class WeeklyScheduleSlotDto implements WeeklyScheduleSlot {
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek: number;

  @IsBoolean()
  enabled: boolean;

  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'startTime must be HH:mm (24h)',
  })
  startTime: string;

  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'endTime must be HH:mm (24h)',
  })
  endTime: string;

  @IsIn(['HOME', 'CLINIC', 'BOTH'])
  serviceMode: ServiceMode;
}

export class UpdateAvailabilityDto implements UpdateAvailabilityRequest {
  @IsBoolean()
  acceptsHome: boolean;

  @IsBoolean()
  acceptsClinic: boolean;

  @IsInt()
  @Min(1)
  @Max(50)
  maxRadiusKm: number;

  @IsInt()
  @Min(0)
  @Max(500000)
  extraKmFeeVnd: number;

  @IsInt()
  @Min(0)
  @Max(120)
  bufferMinutes: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(7)
  @ValidateNested({ each: true })
  @Type(() => WeeklyScheduleSlotDto)
  weeklySlots: WeeklyScheduleSlotDto[];
}

