import {
  Body,
  Delete,
  Get,
  HttpException,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseInterceptors,
  UsePipes
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import {
  APIEntityBase,
  type APIEntityDtos,
  APIEntityMethod,
  BaseAdditionalServiceOptionsOverridesDto,
  BulkCreateDto,
  CreateDto,
  type DefaultDtos,
  DeleteAdditionalServiceOptionsOverridesDto,
  DeleteDto,
  FindAdditionalServiceOptionsOverridesDto,
  FindDto,
  FindOneAdditionalServiceOptionsOverridesDto,
  FindOneDto,
  UpdatableValidationPipe,
  UpdateAdditionalServiceOptionsOverridesDto,
  UpdateDto
} from '@node-c/api-common';
import {
  HTTPAccessControlInterceptor,
  HTTPErrorInterceptor,
  type RequestWithLocals
} from '@node-c/api-http';
import {
  DataDefaultData,
  DataEntityService,
  DomainActionSource,
  type DomainBasePrivateOptions,
  DomainBulkCreateResult,
  DomainCreateResult,
  DomainDeleteResult,
  DomainEntityService,
  DomainEntityServiceDefaultData,
  DomainFindOneResult,
  DomainFindResult,
  DomainUpdateResult
} from '@node-c/core';

/**
 * For reference on why the dto validation was done in this way - it's a limitation of Typescript itself:
 *
 * the compiler doesn't emit generic type metadata, making it impossible to achieve a DRY OOP base class with schema validation.
 *
 * At this point, it's a decade-old issue.
 */
@UseInterceptors(HTTPAccessControlInterceptor, HTTPErrorInterceptor)
@UsePipes(UpdatableValidationPipe)
export class RESTAPIEntityController<
  Entity,
  EntityDomainService extends DomainEntityService<
    Entity,
    DataEntityService<Entity, DataEntityServiceData>,
    DomainEntityServiceData,
    Record<string, DataEntityService<Partial<Entity>, DataDefaultData<object>>>,
    DataEntityServiceData
  >,
  Dto extends DefaultDtos<Entity> = DefaultDtos<Entity>,
  DomainEntityServiceData extends DomainEntityServiceDefaultData<Entity> =
    DomainEntityServiceDefaultData<Entity>,
  DataEntityServiceData extends DataDefaultData<Entity> =
    DataDefaultData<Entity>
> extends APIEntityBase<
  Entity,
  EntityDomainService,
  DomainEntityServiceData,
  DataEntityServiceData
> {
  protected settings: { validationWhitelist?: boolean } = {
    validationWhitelist: true
  };

  constructor(
    domainEntityService: EntityDomainService,
    protected dto: APIEntityDtos<Dto>,
    protected readonly reflector: Reflector,
    defaultRouteMethods: string[] = []
  ) {
    super(
      domainEntityService,
      RESTAPIEntityController.getEnabledMethods(dto, defaultRouteMethods)
    );
    const { validationWhitelist } = this.settings;
    this.validationPipe = new UpdatableValidationPipe(reflector, {
      whitelist: validationWhitelist
    });
  }

  @Post('bulk')
  async bulkCreate(
    @Body() body: Dto['BulkCreate'],
    @Req() req: RequestWithLocals<unknown>
  ): Promise<DomainBulkCreateResult<Entity>> {
    this.checkMethod(APIEntityMethod.BulkCreate);
    const { data, ...options } = await this.processNestedValidations<
      BulkCreateDto<Entity>
    >(body, {
      dto: this.dto.bulkCreate,
      dtoType: 'body',
      optionsOverridesByServiceDto: BaseAdditionalServiceOptionsOverridesDto
    });
    return await this.domainEntityService.bulkCreate(
      data,
      options,
      this.getPrivateOptions(req)
    );
  }

  protected checkMethod(method: string): void {
    if (!this.inUseDefaultMethods[method]) {
      throw new HttpException(
        { message: 'Not found', statusCode: HttpStatus.NOT_FOUND },
        HttpStatus.NOT_FOUND
      );
    }
  }

  @Post()
  async create(
    @Body() body: Dto['Create'],
    @Req() req: RequestWithLocals<unknown>
  ): Promise<DomainCreateResult<Entity>> {
    this.checkMethod(APIEntityMethod.Create);
    const { data, ...options } = await this.processNestedValidations<
      CreateDto<Entity>
    >(body, {
      dto: this.dto.create,
      dtoType: 'body',
      optionsOverridesByServiceDto: BaseAdditionalServiceOptionsOverridesDto
    });
    return await this.domainEntityService.create(
      data,
      options,
      this.getPrivateOptions(req)
    );
  }

  @Delete()
  async delete(
    @Body() body: Dto['Delete'],
    @Req() req: RequestWithLocals<unknown>
  ): Promise<DomainDeleteResult<Entity>> {
    this.checkMethod(APIEntityMethod.Delete);
    return await this.domainEntityService.delete(
      await this.processNestedValidations<DeleteDto>(body, {
        dto: this.dto.delete,
        dtoType: 'body',
        optionsOverridesByServiceDto: DeleteAdditionalServiceOptionsOverridesDto
      }),
      this.getPrivateOptions(req)
    );
  }

  @Get()
  async find(
    @Query() query: Dto['Find'],
    @Req() req: RequestWithLocals<unknown>
  ): Promise<DomainFindResult<Entity> | void> {
    this.checkMethod(APIEntityMethod.Find);
    return await this.domainEntityService.find(
      await this.processNestedValidations<FindDto>(query, {
        dto: this.dto.find,
        dtoType: 'query',
        optionsOverridesByServiceDto: FindAdditionalServiceOptionsOverridesDto
      }),
      this.getPrivateOptions(req)
    );
  }

  @Get('/item/:id')
  async findOne(
    @Param('id') id: number | string,
    @Query() query: Dto['FindOne'],
    @Req() req: RequestWithLocals<unknown>
  ): Promise<DomainFindOneResult<Entity> | void> {
    this.checkMethod(APIEntityMethod.FindOne);
    const options = await this.processNestedValidations<FindOneDto>(query, {
      dto: this.dto.findOne,
      dtoType: 'query',
      optionsOverridesByServiceDto: FindOneAdditionalServiceOptionsOverridesDto
    });
    return await this.domainEntityService.findOne(
      { ...options, filters: { ...options.filters, id } },
      this.getPrivateOptions(req)
    );
  }

  // the requests with an API key come from other systems, and the rest from users, including anonymous ones
  protected getPrivateOptions(
    req: RequestWithLocals<unknown, unknown>
  ): DomainBasePrivateOptions {
    const { id, locals } = req;
    return {
      requestId: typeof id === 'string' ? id : undefined,
      source: locals?.isApiKeyRoute
        ? DomainActionSource.System
        : DomainActionSource.User,
      userId: locals?.userId
    };
  }

  @Patch()
  async update(
    @Body() body: Dto['Update'],
    @Req() req: RequestWithLocals<unknown>
  ): Promise<DomainUpdateResult<Entity>> {
    this.checkMethod(APIEntityMethod.Update);
    const { data, ...options } = await this.processNestedValidations<
      UpdateDto<Entity>
    >(body, {
      dto: this.dto.update,
      dtoType: 'body',
      optionsOverridesByServiceDto: UpdateAdditionalServiceOptionsOverridesDto
    });
    return await this.domainEntityService.update(
      data,
      options,
      this.getPrivateOptions(req)
    );
  }
}
