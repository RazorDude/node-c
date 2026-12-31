import { Injectable } from '@nestjs/common';

import { ConfigProviderService, HttpMethod, httpRequest } from '@node-c/core';

import { AppConfigTestApp } from '../../../../common/definitions/common.definitions.js';

@Injectable()
export class DomainIAMHealthService {
  constructor(
    protected configProvider: ConfigProviderService<AppConfigTestApp>
  ) {}

  async checkUpstream(fail?: boolean): Promise<{
    ok: boolean;
    serviceName: string;
    status: number;
  }> {
    const issuerUri =
      this.configProvider.config.domain.iam.authServiceSettings!.okta.oauth2!
        .issuerUri!;
    const { fullResponse } = await httpRequest<{ ok: boolean }>(
      `${issuerUri}/health`,
      {
        method: HttpMethod.GET,
        ...(fail ? { query: { fail: 'true' } } : {}),
        returnFullResponse: true,
        throwOnError: true
      }
    );
    return {
      ok: fullResponse!.body.ok,
      serviceName: fullResponse!.headers['x-service-name'],
      status: fullResponse!.status
    };
  }
}
