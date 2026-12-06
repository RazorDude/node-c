import { Injectable } from '@nestjs/common';

import { BaseCacheCoursesEntityService } from '../../../cacheBase/entities/courses/base.courses.service.js';

@Injectable()
export class DataCacheSentinelHashmapCoursesEntityService extends BaseCacheCoursesEntityService {}
