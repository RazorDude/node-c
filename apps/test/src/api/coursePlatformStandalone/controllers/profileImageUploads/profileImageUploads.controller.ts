import { Controller, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { APIEntityMethod, AccessControlContext } from '@node-c/api-common';
import { RESTAPIEntityController } from '@node-c/api-rest';

import { DataCacheStandaloneProfileImageUpload } from '../../../../data/cacheStandalone/entities/profileImageUploads/profileImageUploads.entity.js';
import { DomainCoursePlatformStandaloneProfileImageUploadsService } from '../../../../domain/coursePlatformStandalone/services/profileImageUploads/profileImageUploads.service.js';

import { APICoursePlatformStandaloneProfileImageUploadsBulkCreateDto } from './dto/bulkCreate.dto.js';
import { APICoursePlatformStandaloneProfileImageUploadsUpdateDto } from './dto/update.dto.js';

@AccessControlContext('CoursePlatformProfileImageUploadsEntityController')
@Injectable()
@Controller('profileImageUploads')
export class APICoursePlatformStandaloneProfileImageUploadsEntityController extends RESTAPIEntityController<
  DataCacheStandaloneProfileImageUpload,
  DomainCoursePlatformStandaloneProfileImageUploadsService
> {
  constructor(
    domainEntityService: DomainCoursePlatformStandaloneProfileImageUploadsService,
    reflector: Reflector
  ) {
    super(
      domainEntityService,
      {
        ...RESTAPIEntityController.getDefaultDtos<DataCacheStandaloneProfileImageUpload>(),
        bulkCreate: APICoursePlatformStandaloneProfileImageUploadsBulkCreateDto,
        update: APICoursePlatformStandaloneProfileImageUploadsUpdateDto
      },
      reflector,
      [
        APIEntityMethod.BulkCreate,
        APIEntityMethod.Delete,
        APIEntityMethod.Update
      ]
    );
  }
}
