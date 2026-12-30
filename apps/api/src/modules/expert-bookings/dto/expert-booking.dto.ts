import {
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class GpsCheckInDto {
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  checkInPhotoUrl: string;

  @IsOptional()
  @IsLatitude()
  lat?: number;

  @IsOptional()
  @IsLongitude()
  lng?: number;
}

export class BookingReasonDto {
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}

export class CheckOutBookingDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  postSessionNotes?: string;
}

export class UpsertSessionNoteDto {
  @IsString()
  @MinLength(2)
  @MaxLength(1000)
  muscleJointAssessment: string;

  @IsString()
  @MinLength(2)
  @MaxLength(1000)
  techniquesPerformed: string;

  @IsString()
  @MinLength(2)
  @MaxLength(1000)
  homeExercises: string;
}

