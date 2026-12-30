import { Global, Module } from '@nestjs/common';

import {
  Constants as NodeCCoreConstants,
  loadDynamicModules
} from '@node-c/core';

import { Constants } from '../../common/definitions/common.constants.js';

import * as FolderData from './services/coursePlatformMembers.services.js';

const { services } = loadDynamicModules(FolderData);

@Global()
@Module({
  providers: [
    {
      provide: NodeCCoreConstants.DOMAIN_MODULE_NAME,
      useValue: Constants.DOMAIN_COURSE_PLATFORM_MEMBERS_MODULE_NAME
    },
    ...services!
  ],
  exports: [...services!]
})
export class DomainCoursePlatformMembersModule {}
