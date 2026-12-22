import { HttpStatus, Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';

import { LoggerService } from '@node-c/core';

import { Duplex } from 'node:stream';

import { Constants } from '../common/definitions/common.constants.js';
import {
  HTTPClientError,
  HTTPClientErrorCode
} from './http.listeners.clientError.definitions.js';

// Node rejects these requests before Express gets them, so no middleware, interceptor or filter sees them
@Injectable()
export class HTTPClientErrorListener implements OnModuleInit {
  @Inject(HttpAdapterHost)
  protected httpAdapterHost: HttpAdapterHost;
  @Inject(LoggerService)
  protected logger: LoggerService;

  onModuleInit(): void {
    this.httpAdapterHost.httpAdapter
      .getHttpServer()
      .on('clientError', (err: HTTPClientError | undefined, socket: Duplex) => {
        this.logger.error({
          errorCode: err?.code,
          errorReason: err?.reason ?? err?.message,
          errorType: 'clientError'
        });
        if (
          err?.code === HTTPClientErrorCode.ConnectionReset ||
          !socket.writable
        ) {
          socket.destroy();
          return;
        }
        let statusCode: number;
        let statusText: string;
        if (err?.code === HTTPClientErrorCode.HeaderOverflow) {
          statusCode = Constants.HTTP_STATUS_REQUEST_HEADER_FIELDS_TOO_LARGE;
          statusText = 'Request Header Fields Too Large';
        } else {
          statusCode = HttpStatus.BAD_REQUEST;
          statusText = 'Bad Request';
        }
        // the rawPacket stays out of the response and the logs, since it may contain credentials
        const body = JSON.stringify({
          error: statusText,
          message: err?.code,
          statusCode
        });
        socket.end(
          `HTTP/1.1 ${statusCode} ${statusText}\r\n` +
            'Content-Type: application/json; charset=utf-8\r\n' +
            `Content-Length: ${Buffer.byteLength(body)}\r\n` +
            'Connection: close\r\n' +
            '\r\n' +
            body
        );
      });
  }
}
