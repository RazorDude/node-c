import type { Type } from '@nestjs/common';

import {
  DomainBulkCreateData,
  DomainBulkCreateOptions,
  DomainCreateData,
  DomainCreateOptions,
  DomainUpdateData,
  DomainUpdateOptions,
  GenericObject
} from '@node-c/core';

import type { BulkCreateDto } from './dto/bulkCreate.dto.js';
import type { CreateDto } from './dto/create.dto.js';
import type { DeleteDto } from './dto/delete.dto.js';
import type { FindDto } from './dto/find.dto.js';
import type { FindOneDto } from './dto/findOne.dto.js';
import type { UpdateDto } from './dto/update.dto.js';

export interface APIEntityDtos<Dto extends DefaultDtos<unknown>> {
  bulkCreate?: Type<Dto['BulkCreate']>;
  create?: Type<Dto['Create']>;
  delete?: Type<Dto['Delete']>;
  find?: Type<Dto['Find']>;
  findOne?: Type<Dto['FindOne']>;
  update?: Type<Dto['Update']>;
}

export interface BulkCreateBody<Entity> extends DomainBulkCreateOptions {
  data: DomainBulkCreateData<Entity>;
}

export type BulkCreateOptions<Entity> = Omit<BulkCreateBody<Entity>, 'data'>;

export interface CreateBody<Entity> extends DomainCreateOptions {
  data: DomainCreateData<Entity>;
}

export type CreateOptions<Entity> = Omit<CreateBody<Entity>, 'data'>;

export interface DefaultDtos<Entity> {
  BulkCreate: BulkCreateDto<Entity>;
  Create: CreateDto<Entity>;
  Delete: DeleteDto;
  Find: FindDto;
  FindOne: FindOneDto;
  Update: UpdateDto<Entity>;
}

export interface ProcessNestedValidationsOptions {
  dto?: Type;
  dtoType: 'body' | 'query';
  filtersDto?: Type;
  optionsOverridesByServiceDto: Type;
}

export interface UpdateBody<Entity> extends DomainUpdateOptions {
  data: DomainUpdateData<Entity>;
  filters: GenericObject<unknown>;
}

export type UpdateOptions<Entity> = Omit<UpdateBody<Entity>, 'data'>;
