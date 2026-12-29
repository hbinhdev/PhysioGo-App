import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

const trimString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class PlaceAutocompleteQueryDto {
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  input: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  sessionToken?: string;
}

export class PlaceDetailsQueryDto {
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  placeId: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  sessionToken?: string;
}
