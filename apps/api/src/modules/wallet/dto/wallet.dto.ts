import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class WalletTopUpDto {
  @IsInt()
  @Min(10000)
  @Max(50000000)
  amountVnd: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class WalletWithdrawDto {
  @IsInt()
  @Min(50000)
  @Max(50000000)
  amountVnd: number;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  bankName: string;

  @IsString()
  @MinLength(6)
  @MaxLength(40)
  bankAccountNumber: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  bankAccountName: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

