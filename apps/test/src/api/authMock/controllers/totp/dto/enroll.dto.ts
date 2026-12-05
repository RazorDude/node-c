import { IsDefined, IsString } from 'class-validator';

export class APIAuthMockTOTPEnrollDto {
  @IsDefined()
  @IsString()
  otpauthUri: string;
}
