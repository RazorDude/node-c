import { Injectable } from '@nestjs/common';

import {
  DataSaveOnConflict,
  DomainBulkCreateOptions,
  DomainBulkCreatePrivateOptions,
  DomainBulkCreateResult,
  DomainCreateOptions,
  DomainCreatePrivateOptions,
  DomainCreateResult,
  DomainEntityService,
  LoggerService
} from '@node-c/core';
import { BulkCreateOptions, CreateOptions } from '@node-c/data-redis';

import { DataCacheHashmapCourseBookmark } from '../../../../data/cacheHashmap/entities/courseBookmarks/courseBookmarks.entity.js';
import { DataCacheHashmapCourseBookmarksEntityService } from '../../../../data/cacheHashmap/entities/courseBookmarks/courseBookmarks.service.js';
import { DataCacheHashmapCourseLibrary } from '../../../../data/cacheHashmap/entities/courseLibraries/courseLibraries.entity.js';
import { DataCacheHashmapCourseLibrariesEntityService } from '../../../../data/cacheHashmap/entities/courseLibraries/courseLibraries.service.js';

// the courseLibrary entity reads the userId of a stored value from its root, so every bookmark write keeps it there
@Injectable()
export class DomainCoursePlatformDelegatedCourseBookmarksService extends DomainEntityService<
  DataCacheHashmapCourseBookmark,
  DataCacheHashmapCourseBookmarksEntityService
> {
  constructor(
    protected courseLibrariesService: DataCacheHashmapCourseLibrariesEntityService,
    dataEntityService: DataCacheHashmapCourseBookmarksEntityService,
    logger: LoggerService
  ) {
    super(dataEntityService, undefined, logger);
  }

  // a bulk create imports bookmarks, so the courses that are already bookmarked keep their bookmarks as they are
  async bulkCreate(
    data: Partial<DataCacheHashmapCourseBookmark>[],
    options?: DomainBulkCreateOptions,
    privateOptions?: DomainBulkCreatePrivateOptions
  ): Promise<DomainBulkCreateResult<DataCacheHashmapCourseBookmark>> {
    const { courseLibrariesService, dataEntityService } = this;
    const libraries: Partial<DataCacheHashmapCourseLibrary>[] = [];
    const libraryUserIds: Record<string, boolean> = {};
    for (const bookmark of data) {
      const { userId } = bookmark;
      if (Object.hasOwn(libraryUserIds, `${userId}`)) {
        continue;
      }
      libraryUserIds[`${userId}`] = true;
      libraries.push({ userId });
    }
    return await dataEntityService.transaction(async (transactionId) => {
      await courseLibrariesService.bulkCreate(libraries, {
        onConflict: DataSaveOnConflict.Update,
        transactionId
      });
      const bulkCreateOptions: DomainBulkCreateOptions<BulkCreateOptions> = {
        ...options,
        onConflict: DataSaveOnConflict.DoNothing,
        transactionId
      };
      return await super.bulkCreate(data, bulkCreateOptions, privateOptions);
    });
  }

  async create(
    data: Partial<DataCacheHashmapCourseBookmark>,
    options?: DomainCreateOptions,
    privateOptions?: DomainCreatePrivateOptions
  ): Promise<DomainCreateResult<DataCacheHashmapCourseBookmark>> {
    const { courseLibrariesService, dataEntityService } = this;
    return await dataEntityService.transaction(async (transactionId) => {
      await courseLibrariesService.create(
        { userId: data.userId },
        { onConflict: DataSaveOnConflict.Update, transactionId }
      );
      const createOptions: DomainCreateOptions<CreateOptions> = {
        ...options,
        transactionId
      };
      return await super.create(data, createOptions, privateOptions);
    });
  }

  protected getLibrariesWithDeletedCourses(
    courseLibraries: DataCacheHashmapCourseLibrary[],
    deletedCourseIds: Record<string, boolean>
  ): {
    emptiedLibraryUserIds: number[];
    hasDeletedCourseBookmarks: boolean;
    resetLibraryUserIds: number[];
  } {
    const emptiedLibraryUserIds: number[] = [];
    const resetLibraryUserIds: number[] = [];
    let hasDeletedCourseBookmarks = false;
    for (const courseLibrary of courseLibraries) {
      const { library, userId } = courseLibrary;
      const lastOpenedCourseId = library?.lastOpenedCourseId;
      const storedBookmarks = library?.bookmarks;
      // the stored values aren't validated, so the bookmarks can have any type
      const bookmarks = Array.isArray(storedBookmarks) ? storedBookmarks : [];
      let deletedBookmarkCount = 0;
      for (const bookmark of bookmarks) {
        if (Object.hasOwn(deletedCourseIds, `${bookmark.courseId}`)) {
          deletedBookmarkCount++;
        }
      }
      if (deletedBookmarkCount > 0) {
        hasDeletedCourseBookmarks = true;
      }
      if (typeof lastOpenedCourseId === 'undefined') {
        if (
          deletedBookmarkCount > 0 &&
          deletedBookmarkCount === bookmarks.length
        ) {
          emptiedLibraryUserIds.push(userId);
        }
        continue;
      }
      if (Object.hasOwn(deletedCourseIds, `${lastOpenedCourseId}`)) {
        resetLibraryUserIds.push(userId);
      }
    }
    return {
      emptiedLibraryUserIds,
      hasDeletedCourseBookmarks,
      resetLibraryUserIds
    };
  }

  async removeBookmarksOfCourses(courseIds: number[]): Promise<void> {
    const { courseLibrariesService, dataEntityService } = this;
    const deletedCourseIds: Record<string, boolean> = {};
    for (const courseId of courseIds) {
      deletedCourseIds[`${courseId}`] = true;
    }
    const { items: courseLibraries } = await courseLibrariesService.find({
      findAll: true
    });
    const {
      emptiedLibraryUserIds,
      hasDeletedCourseBookmarks,
      resetLibraryUserIds
    } = this.getLibrariesWithDeletedCourses(courseLibraries, deletedCourseIds);
    if (!hasDeletedCourseBookmarks && resetLibraryUserIds.length === 0) {
      return;
    }
    await dataEntityService.transaction(async (transactionId) => {
      if (resetLibraryUserIds.length > 0) {
        await courseLibrariesService.delete({
          filters: { userId: resetLibraryUserIds },
          transactionId
        });
      }
      if (hasDeletedCourseBookmarks) {
        await dataEntityService.delete(
          { filters: { courseId: courseIds }, transactionId },
          { requirePrimaryKeys: false }
        );
      }
      if (emptiedLibraryUserIds.length > 0) {
        await courseLibrariesService.delete({
          filters: { userId: emptiedLibraryUserIds },
          transactionId
        });
      }
    });
  }
}
