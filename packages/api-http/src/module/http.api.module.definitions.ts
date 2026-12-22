import { ModuleMetadata } from '@nestjs/common';

import { GenericObject } from '@node-c/core';

export interface HTTPAPIModuleClientError {
  code?: string;
  message?: string;
  rawPacket?: Buffer;
  reason?: string;
}

export enum HTTPAPIModuleClientErrorCode {
  ConnectionReset = 'ECONNRESET',
  HeaderOverflow = 'HPE_HEADER_OVERFLOW'
}

export interface HTTPAPIModuleOptions {
  controllers?: ModuleMetadata['controllers'];
  exports?: ModuleMetadata['exports'];
  folderData: GenericObject<unknown>;
  imports?: {
    atEnd?: ModuleMetadata['imports'];
    atStart?: ModuleMetadata['imports'];
  };
  moduleClass: unknown;
  moduleName: string;
  providers?: ModuleMetadata['providers'];
}
