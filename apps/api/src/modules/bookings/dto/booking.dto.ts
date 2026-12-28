import {
  IsUUID,
  IsInt,
  Min,
  Max,
  IsIn,
  IsOptional,
  Matches,
  MaxLength,
  IsISO8601,
} from 'class-validator';
export class DayQuery {
  @IsUUID() providerId: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsISO8601({ strict: true }) date: string;
  @IsOptional() @Matches(/^[A-Z0-9_-]{1,40}$/) staff?: string;
  @IsOptional() @IsUUID() specialtyId?: string;
}
class Start {
  @IsISO8601({ strict: true })
  @Matches(/T\d{2}:\d{2}(:00(\.000)?)?(Z|[+-]\d{2}:\d{2})$/)
  start: string;
}
export class ShiftDto extends Start {
  @IsUUID() providerId: string;
  @IsUUID() specialtyId: string;
  @Matches(/^[A-Z0-9_-]{1,40}$/) staff: string;
  @Matches(/^[A-Z0-9_-]{1,40}$/) bed: string;
  @IsISO8601({ strict: true }) @Matches(/T.*(Z|[+-]\d{2}:\d{2})$/) end: string;
  @IsInt() @Min(5) @Max(480) duration: number;
  @IsInt() @Min(0) @Max(120) buffer: number;
  @IsInt() @Min(0) @Max(1000000000) price: number;
}
class Slot extends Start {
  @IsUUID() shiftId: string;
}
export class CreateDto extends Slot {
  @IsUUID() customerId: string;
  @IsUUID('4') requestId: string;
  @IsIn(['COUNTER', 'ONLINE']) source: string;
}
export class MoveDto extends Slot {
  @IsInt() @Min(1) version: number;
}
export class CancelDto {
  @IsInt() @Min(1) version: number;
  @Matches(/\S/) @MaxLength(500) reason: string;
}
export class EventDto {
  @IsInt() @Min(1) version: number;
  @IsIn(['IN_PROGRESS', 'COMPLETED', 'NO_SHOW']) status: string;
}
