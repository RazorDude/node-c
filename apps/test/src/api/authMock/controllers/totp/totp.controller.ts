import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Injectable,
  Post,
  UseInterceptors
} from '@nestjs/common';

import { HTTPErrorInterceptor } from '@node-c/api-http';

import type {
  DomainAuthMockTOTPEnrollResult,
  DomainAuthMockTOTPGetCodeResult
} from '../../../../domain/authMock/services/totp/totp.definitions.js';
import { DomainAuthMockTOTPService } from '../../../../domain/authMock/services/totp/totp.service.js';

import { APIAuthMockTOTPEnrollDto } from './dto/enroll.dto.js';
import { APIAuthMockTOTPGetCodeDto } from './dto/getCode.dto.js';

@Injectable()
@Controller('totp')
@UseInterceptors(HTTPErrorInterceptor)
export class APIAuthMockTOTPController {
  constructor(protected domainTOTPService: DomainAuthMockTOTPService) {}

  @Post('enrollments')
  enroll(
    @Body() body: APIAuthMockTOTPEnrollDto
  ): DomainAuthMockTOTPEnrollResult {
    return this.domainTOTPService.enroll({ otpauthUri: body.otpauthUri });
  }

  @HttpCode(HttpStatus.OK)
  @Post('codes')
  getCode(
    @Body() body: APIAuthMockTOTPGetCodeDto
  ): DomainAuthMockTOTPGetCodeResult {
    return this.domainTOTPService.getCode({
      accountName: body.accountName,
      offsetSteps: body.offsetSteps,
      timeInSeconds: body.timeInSeconds
    });
  }
}
