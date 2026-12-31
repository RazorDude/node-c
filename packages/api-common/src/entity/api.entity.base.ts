import { Inject, ValidationPipe } from '@nestjs/common';

import {
  DataDefaultData,
  DataEntityService,
  DomainEntityService,
  DomainEntityServiceDefaultData,
  GenericObject,
  LoggerService,
  isGenericObject
} from '@node-c/core';

import { APIEntityMethod } from '../common/definitions/common.definitions.js';

import type {
  APIEntityDtos,
  DefaultDtos,
  ProcessNestedValidationsOptions
} from './api.entity.definitions.js';
import { BaseAdditionalServiceOptionsOverridesDto } from './dto/base.dto.js';
import { BulkCreateDto } from './dto/bulkCreate.dto.js';
import { CreateDto } from './dto/create.dto.js';
import { DeleteDto } from './dto/delete.dto.js';
import { FindDto } from './dto/find.dto.js';
import { FindOneDto } from './dto/findOne.dto.js';
import { UpdateDto } from './dto/update.dto.js';

export abstract class APIEntityBase<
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
> {
  static allDefaultMethods: APIEntityMethod[] = [
    APIEntityMethod.BulkCreate,
    APIEntityMethod.Create,
    APIEntityMethod.Delete,
    APIEntityMethod.Find,
    APIEntityMethod.FindOne,
    APIEntityMethod.Update
  ];
  protected inUseDefaultMethods: GenericObject<boolean>;
  @Inject(LoggerService)
  protected logger: LoggerService;
  // set by the subclasses that validate their input with DTOs
  protected validationPipe: ValidationPipe;

  constructor(
    protected domainEntityService: EntityDomainService,
    // might need to become an optional parameter in the future, depending on what inherits this class
    protected defaultMethods: string[]
  ) {
    const inUseDefaultMethods: GenericObject<boolean> = {};
    for (const method of defaultMethods) {
      inUseDefaultMethods[method] = true;
    }
    this.inUseDefaultMethods = inUseDefaultMethods;
  }

  protected abstract checkMethod(method: string): void;

  static getDefaultDtos<EntityForDtos>(): Required<
    APIEntityDtos<DefaultDtos<EntityForDtos>>
  > {
    return {
      bulkCreate: BulkCreateDto,
      create: CreateDto,
      delete: DeleteDto,
      find: FindDto,
      findOne: FindOneDto,
      update: UpdateDto
    };
  }

  protected static getEnabledMethods(
    dto: object,
    defaultMethods: string[]
  ): string[] {
    if (defaultMethods.length > 0) {
      return defaultMethods;
    }
    const allowedMethods: GenericObject<boolean> = {};
    for (const method of this.allDefaultMethods) {
      allowedMethods[method] = true;
    }
    const enabledMethods: string[] = [];
    for (const method in dto) {
      if (allowedMethods[method]) {
        enabledMethods.push(method);
      }
    }
    return enabledMethods;
  }

  protected async processNestedValidations<
    InputData extends {
      filters?: GenericObject;
      optionsOverridesByService?: GenericObject<BaseAdditionalServiceOptionsOverridesDto> | null;
    }
  >(
    data: InputData,
    options: ProcessNestedValidationsOptions
  ): Promise<InputData> {
    const { validationPipe } = this;
    const { dto, dtoType, filtersDto, optionsOverridesByServiceDto } = options;
    const validatedData: InputData = await validationPipe.transform(data, {
      metatype: dto,
      type: dtoType
    });
    // class-validator checks a nested DTO with the options of its parent, so the filters get a call of their own
    if (filtersDto) {
      validatedData.filters = await validationPipe.transform(
        validatedData.filters,
        { metatype: filtersDto, type: dtoType }
      );
    }
    const optionsOverridesByService: unknown = data.optionsOverridesByService;
    if (
      !isGenericObject(optionsOverridesByService) ||
      optionsOverridesByService instanceof Date
    ) {
      return validatedData;
    }
    const validatedOptionsOverridesByService: GenericObject<BaseAdditionalServiceOptionsOverridesDto> =
      {};
    for (const serviceName in optionsOverridesByService) {
      validatedOptionsOverridesByService[serviceName] =
        await validationPipe.transform(optionsOverridesByService[serviceName], {
          metatype: optionsOverridesByServiceDto,
          type: dtoType
        });
    }
    validatedData.optionsOverridesByService =
      validatedOptionsOverridesByService;
    return validatedData;
  }
}
