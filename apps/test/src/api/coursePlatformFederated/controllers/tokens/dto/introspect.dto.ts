import { IsDefined, IsNotEmpty, IsString } from 'class-validator';

export class APICoursePlatformFederatedTokensIntrospectDto {
  @IsDefined()
  @IsNotEmpty()
  @IsString()
  token: string;
}
