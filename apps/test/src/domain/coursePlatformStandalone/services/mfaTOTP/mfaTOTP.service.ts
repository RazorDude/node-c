import { Injectable } from '@nestjs/common';

import { IAMMFATOTPService } from '@node-c/domain-iam';

import { DataDBUser } from '../../../../data/db/entities/users/users.entity.js';

@Injectable()
export class DomainCoursePlatformStandaloneMFATOTPService extends IAMMFATOTPService<DataDBUser> {}
