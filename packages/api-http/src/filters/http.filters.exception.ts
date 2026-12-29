import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Inject
} from '@nestjs/common';

import { LoggerService } from '@node-c/core';

import { Response } from 'express';

/* The purpose of the class is to handle HttpExceptions that are not caught by the HTTPErrorInterceptor. */
// @Catch(HttpException)
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  @Inject(LoggerService)
  protected logger: LoggerService;

  catch(exception: HttpException, host: ArgumentsHost): void {
    this.logger.error(exception);
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const status =
      ('getStatus' in exception && exception.getStatus()) ||
      (exception as unknown as { status?: number } | undefined)?.status ||
      HttpStatus.INTERNAL_SERVER_ERROR;
    response.status(status).json({
      error: exception.message,
      statusCode: status
    });
  }
}
