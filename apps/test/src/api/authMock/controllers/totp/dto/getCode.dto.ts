import {
  IsDefined,
  IsInt,
  IsNumber,
  IsOptional,
  IsString
} from 'class-validator';

export class APIAuthMockTOTPGetCodeDto {
  @IsDefined()
  @IsString()
  accountName: string;

  @IsInt()
  @IsOptional()
  offsetSteps?: number;

  @IsNumber()
  @IsOptional()
  timeInSeconds?: number;
}
