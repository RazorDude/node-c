import {
  DynamicModule,
  Inject,
  MiddlewareConsumer,
  ModuleMetadata
} from '@nestjs/common';
import { APP_FILTER, HttpAdapterHost } from '@nestjs/core';

import { APIAuthorizationService } from '@node-c/api-common';
import { ConfigProviderService, loadDynamicModules } from '@node-c/core';

import express, { Response } from 'express';

import { Constants } from '../common/definitions/common.constants.js';
import { RequestWithLocals } from '../common/definitions/common.definitions.js';
import { HttpExceptionFilter } from '../filters/http.filters.exception.js';
import { HTTPClientErrorListener } from '../listeners/http.listeners.clientError.js';
import { HTTPAuthorizationMiddleware } from '../middlewares/http.middlewares.authorization.js';
import { HTTPCORSMiddleware } from '../middlewares/http.middlewares.cors.js';
import { HTTPQueryMiddleware } from '../middlewares/http.middlewares.query.js';
import { HTTPRequestLoggingMiddleware } from '../middlewares/http.middlewares.requestLogging.js';
import { HTTPAPIModuleOptions } from './http.api.module.definitions.js';

export class HTTPAPIModule {
  @Inject(ConfigProviderService)
  protected configProvider: ConfigProviderService;
  @Inject(HttpAdapterHost)
  protected httpAdapterHost: HttpAdapterHost;
  @Inject(Constants.API_MODULE_NAME)
  protected moduleName: string;

  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(HTTPQueryMiddleware).forRoutes('*');
    consumer
      .apply(
        express.urlencoded({
          verify: HTTPAPIModule.rawBodyBuffer,
          extended: true
        })
      )
      .forRoutes('*');
    consumer
      .apply(express.json({ verify: HTTPAPIModule.rawBodyBuffer }))
      .forRoutes('*');
    consumer
      .apply(express.text({ verify: HTTPAPIModule.rawBodyBuffer }))
      .forRoutes('*');
    consumer.apply(HTTPRequestLoggingMiddleware).forRoutes('*');
    consumer.apply(HTTPCORSMiddleware).forRoutes('*');
    consumer.apply(HTTPAuthorizationMiddleware).forRoutes('*');
  }

  // the filters of the query string are nested objects, which the default parser of Express 5 doesn't read
  onModuleInit(): void {
    this.httpAdapterHost.httpAdapter
      .getInstance()
      .set('query parser', 'extended');
  }

  static rawBodyBuffer(
    this: void,
    req: RequestWithLocals<unknown>,
    _res: Response,
    buffer: Buffer
  ): void {
    if (buffer.length > 0) {
      req.rawBody = buffer.toString();
    }
  }

  static register(options: HTTPAPIModuleOptions): DynamicModule {
    const { folderData, imports: additionalImports, moduleClass } = options;
    const { atEnd: importsAtEnd, atStart: importsAtStart } =
      additionalImports || {};
    const { controllers, services } = loadDynamicModules(folderData);
    return {
      module: moduleClass as DynamicModule['module'],
      imports: [...(importsAtStart || []), ...(importsAtEnd || [])],
      providers: [
        {
          provide: Constants.API_MODULE_NAME,
          useValue: options.moduleName
        },
        {
          provide: APP_FILTER,
          useClass: HttpExceptionFilter
        },
        APIAuthorizationService,
        HTTPClientErrorListener,
        ...(options.providers || []),
        ...(services || [])
      ],
      controllers: [
        ...(controllers || []),
        ...(options.controllers || [])
      ] as unknown as ModuleMetadata['controllers'],
      exports: [...(services || []), ...(options.exports || [])]
    };
  }
}
