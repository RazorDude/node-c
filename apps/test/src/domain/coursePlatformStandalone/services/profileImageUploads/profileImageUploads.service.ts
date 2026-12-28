import { HttpStatus, Injectable } from '@nestjs/common';

import {
  ApplicationError,
  DomainBulkCreateOptions,
  DomainBulkCreatePrivateOptions,
  DomainBulkCreateResult,
  DomainEntityService,
  DomainUpdateOptions,
  DomainUpdatePrivateOptions,
  DomainUpdateResult
} from '@node-c/core';
import { BulkCreatePrivateOptions } from '@node-c/data-redis';

import { DataCacheStandaloneProfileImageUploadStatus } from '../../../../data/cacheStandalone/entities/profileImageUploads/profileImageUploads.definitions.js';
import { DataCacheStandaloneProfileImageUpload } from '../../../../data/cacheStandalone/entities/profileImageUploads/profileImageUploads.entity.js';
import { DataCacheStandaloneProfileImageUploadsEntityService } from '../../../../data/cacheStandalone/entities/profileImageUploads/profileImageUploads.service.js';
import { DomainCoursePlatformStandaloneUsersService } from '../users/users.service.js';

@Injectable()
export class DomainCoursePlatformStandaloneProfileImageUploadsService extends DomainEntityService<
  DataCacheStandaloneProfileImageUpload,
  DataCacheStandaloneProfileImageUploadsEntityService
> {
  constructor(
    dataEntityService: DataCacheStandaloneProfileImageUploadsEntityService,
    protected usersService: DomainCoursePlatformStandaloneUsersService
  ) {
    super(dataEntityService);
  }

  async bulkCreate(
    data: Partial<DataCacheStandaloneProfileImageUpload>[],
    options?: DomainBulkCreateOptions,
    privateOptions?: DomainBulkCreatePrivateOptions
  ): Promise<DomainBulkCreateResult<DataCacheStandaloneProfileImageUpload>> {
    const uploads: Partial<DataCacheStandaloneProfileImageUpload>[] = [];
    for (const item of data) {
      const { contentType, name } = item;
      if (!name || !/\.\w+$/u.test(name)) {
        throw new ApplicationError(
          `The file name "${name}" has no extension.`,
          { errorCode: HttpStatus.BAD_REQUEST }
        );
      }
      if (!contentType?.startsWith('image/')) {
        throw new ApplicationError(`The file "${name}" isn't an image.`, {
          errorCode: HttpStatus.UNSUPPORTED_MEDIA_TYPE
        });
      }
      uploads.push({
        ...item,
        status: DataCacheStandaloneProfileImageUploadStatus.Pending
      });
    }
    const bulkCreatePrivateOptions: BulkCreatePrivateOptions &
      DomainBulkCreatePrivateOptions = { ...privateOptions, validate: true };
    return await super.bulkCreate(uploads, options, bulkCreatePrivateOptions);
  }

  async update(
    data: Partial<DataCacheStandaloneProfileImageUpload>,
    options: DomainUpdateOptions,
    privateOptions?: DomainUpdatePrivateOptions
  ): Promise<DomainUpdateResult<DataCacheStandaloneProfileImageUpload>> {
    const updateResult = await super.update(
      data,
      { ...options, returnData: true },
      privateOptions
    );
    const { items: uploads } = updateResult.result;
    if (!uploads?.length) {
      throw new ApplicationError("The profile image upload doesn't exist.", {
        errorCode: HttpStatus.NOT_FOUND
      });
    }
    if (data.status === DataCacheStandaloneProfileImageUploadStatus.Uploaded) {
      for (const upload of uploads) {
        const { id, userId } = upload;
        await this.usersService.update(
          { profileImageKey: `profileImages/${userId}/${id}` },
          { filters: { id: userId } },
          privateOptions
        );
      }
    }
    return updateResult;
  }
}
