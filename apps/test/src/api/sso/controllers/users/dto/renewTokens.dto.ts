import { IAMAuthenticationManagerRenewTokensData } from '@node-c/domain-iam';

import { IsDefined, IsNotEmpty, IsString } from 'class-validator';

export class SSOUsersRenewTokensDto implements IAMAuthenticationManagerRenewTokensData {
  @IsDefined()
  @IsNotEmpty()
  @IsString()
  accessToken: string;

  @IsDefined()
  @IsNotEmpty()
  @IsString()
  refreshToken: string;
}
