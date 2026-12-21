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
  type BulkCreateBody,
  BulkCreateDto,
  type CreateBody,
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
  type UpdateBody,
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
  type DomainDeleteOptions,
  DomainDeleteResult,
  DomainEntityService,
  DomainEntityServiceDefaultData,
  type DomainFindOneOptions,
  DomainFindOneResult,
  type DomainFindOptions,
  DomainFindResult,
  DomainUpdateResult
} from '@node-c/core';

// TODO: a middleware for converting string booleans to booleans
// TODO: add the ability to specify which dataServices are exposed by the domainService and for which methods
@UseInterceptors(HTTPAccessControlInterceptor, HTTPErrorInterceptor)
export class RESTAPIEntityControllerWithoutDto<
  Entity,
  EntityDomainService extends DomainEntityService<
    Entity,
    DataEntityService<Entity, DataEntityServiceData>,
    DomainEntityServiceData,
    Record<string, DataEntityService<Partial<Entity>, DataDefaultData<object>>>,
    DataEntityServiceData
  >,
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
  @Post('bulk')
  async bulkCreate(
    @Body() body: BulkCreateBody<Entity>,
    @Req() req: RequestWithLocals<unknown>
  ): Promise<DomainBulkCreateResult<Entity>> {
    this.checkMethod(APIEntityMethod.BulkCreate);
    const { data, ...options } = body;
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
    @Body() body: CreateBody<Entity>,
    @Req() req: RequestWithLocals<unknown>
  ): Promise<DomainCreateResult<Entity>> {
    this.checkMethod(APIEntityMethod.Create);
    const { data, ...options } = body;
    return await this.domainEntityService.create(
      data,
      options,
      this.getPrivateOptions(req)
    );
  }

  @Delete()
  async delete(
    @Body() body: DomainDeleteOptions,
    @Req() req: RequestWithLocals<unknown>
  ): Promise<DomainDeleteResult<Entity>> {
    this.checkMethod(APIEntityMethod.Delete);
    return await this.domainEntityService.delete(
      body,
      this.getPrivateOptions(req)
    );
  }

  @Get()
  async find(
    @Query() query: DomainFindOptions,
    @Req() req: RequestWithLocals<unknown>
  ): Promise<DomainFindResult<Entity> | void> {
    this.checkMethod(APIEntityMethod.Find);
    return await this.domainEntityService.find(
      query,
      this.getPrivateOptions(req)
    );
  }

  @Get('/item/:id')
  async findOne(
    @Param('id') id: number | string,
    @Query()
    query: Omit<DomainFindOneOptions, 'filters'> &
      Partial<Pick<DomainFindOneOptions, 'filters'>>,
    @Req() req: RequestWithLocals<unknown>
  ): Promise<DomainFindOneResult<Entity> | void> {
    this.checkMethod(APIEntityMethod.FindOne);
    return await this.domainEntityService.findOne(
      { ...query, filters: { ...query.filters, id } },
      this.getPrivateOptions(req)
    );
  }

  // the requests with an API key come from other systems, and the rest from users, including anonymous ones
  protected getPrivateOptions(
    req: RequestWithLocals<unknown>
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
    @Body() body: UpdateBody<Entity>,
    @Req() req: RequestWithLocals<unknown>
  ): Promise<DomainUpdateResult<Entity>> {
    this.checkMethod(APIEntityMethod.Update);
    const { data, ...options } = body;
    return await this.domainEntityService.update(
      data,
      options,
      this.getPrivateOptions(req)
    );
  }
}

/**
 * For reference on why the dto validation was done in this way - it's a limitation of Typescript itself:
 *
 * the compiler doesn't emit generic type metadata, making it impossible to achieve a DRY OOP base class with schema validation.
 *
 * At this point, it's a decade-old issue.
 */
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
> extends RESTAPIEntityControllerWithoutDto<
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
    return await super.bulkCreate.apply(this, [
      await this.processNestedValidations<BulkCreateDto<Entity>>(body, {
        dto: this.dto.bulkCreate,
        dtoType: 'body',
        optionsOverridesByServiceDto: BaseAdditionalServiceOptionsOverridesDto
      }),
      req
    ]);
  }

  @Post()
  async create(
    @Body()
    body: Dto['Create'],
    @Req() req: RequestWithLocals<unknown>
  ): Promise<DomainCreateResult<Entity>> {
    return await super.create.apply(this, [
      await this.processNestedValidations<CreateDto<Entity>>(body, {
        dto: this.dto.create,
        dtoType: 'body',
        optionsOverridesByServiceDto: BaseAdditionalServiceOptionsOverridesDto
      }),
      req
    ]);
  }

  @Delete()
  async delete(
    @Body() body: Dto['Delete'],
    @Req() req: RequestWithLocals<unknown>
  ): Promise<DomainDeleteResult<Entity>> {
    return await super.delete.apply(this, [
      await this.processNestedValidations<DeleteDto>(body, {
        dto: this.dto.delete,
        dtoType: 'body',
        optionsOverridesByServiceDto: DeleteAdditionalServiceOptionsOverridesDto
      }),
      req
    ]);
  }

  @Get()
  async find(
    @Query() query: Dto['Find'],
    @Req() req: RequestWithLocals<unknown>
  ): Promise<DomainFindResult<Entity> | void> {
    return await super.find.apply(this, [
      await this.processNestedValidations<FindDto>(query, {
        dto: this.dto.find,
        dtoType: 'query',
        optionsOverridesByServiceDto: FindAdditionalServiceOptionsOverridesDto
      }),
      req
    ]);
  }

  @Get('/item/:id')
  async findOne(
    @Param('id') id: number | string,
    @Query() query: Dto['FindOne'],
    @Req() req: RequestWithLocals<unknown>
  ): Promise<DomainFindOneResult<Entity> | void> {
    return await super.findOne.apply(this, [
      id,
      await this.processNestedValidations<FindOneDto>(query, {
        dto: this.dto.findOne,
        dtoType: 'query',
        optionsOverridesByServiceDto:
          FindOneAdditionalServiceOptionsOverridesDto
      }),
      req
    ]);
  }

  @Patch()
  async update(
    @Body() body: Dto['Update'],
    @Req() req: RequestWithLocals<unknown>
  ): Promise<DomainUpdateResult<Entity>> {
    return await super.update.apply(this, [
      await this.processNestedValidations<UpdateDto<Entity>>(body, {
        dto: this.dto.update,
        dtoType: 'body',
        optionsOverridesByServiceDto: UpdateAdditionalServiceOptionsOverridesDto
      }),
      req
    ]);
  }
}
