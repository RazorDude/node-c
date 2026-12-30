# Defining Entities

Every storage type has its own way of describing an entity, but the architecture is the same: an **entity** (schema), an **entity module** that registers the repository, and an **entity service** that the domain layer uses. All three live in one folder, and the data module picks them up from its index file.

This allows us to create a unified set of interfaces across the different data storage types, which are storage type agnostic. We get a single programmatic API for all storage types - the `DataEntityService`.

```
apps/test/src/data/<dataModule>/
  <dataModule>.module.ts           - DataXModule.register() - the storage connection
  entities/
    <dataModule>.entities.ts       - re-exports everything below (read by loadDynamicModules)
    <entity>/
      <entity>.entity.ts           - schema + TypeScript interface
      <entity>.module.ts           - registers the repository, provides/exports the service
      <entity>.service.ts          - the data entity service
  migrations/, seeds/common/       - RDB only
```

```mermaid
flowchart LR
  IDX["&lt;dataModule&gt;.entities.ts<br/>(index)"] --> DM["Data module<br/>e.g. DataDBModule.register()"]
  DM -->|loadDynamicModules| EM["*Module exports<br/>(entity modules)"]
  DM -->|loadDynamicModules| EN["*Entity exports<br/>(TypeORM only)"]
  EM --> RP[Repository for the schema]
  EM --> SV[Entity service]
  SV --> DOM[Domain entity service]
```

`loadDynamicModules` sorts exports by their **name suffix** - `...Module`, `...Entity`, `...Service`, `...Controller` - and skips names starting with `base` (see [Core utilities](../Fundamentals/core-utilities.md)). An entity module that isn't exported from the index file, or is named without the `Module` suffix, is never registered.

## Relational databases (TypeORM)

Entities are TypeORM `EntitySchema` objects, not decorated classes.

```typescript
// courses.entity.ts
export interface DataDBCourse extends DBEntity {
  courseType?: DataDBCourseType;
  courseTypeId: number;
  name: string;
}

export const DataDBCourseEntitySchema = new EntitySchema<DataDBCourse>({
  columns: {
    ...DBEntitySchema.columns, // id, createdAt, updatedAt, deletedAt
    courseTypeId: { type: 'integer' },
    name: { type: 'varchar' }
  },
  relations: {
    courseType: { type: 'many-to-one', target: 'courseType', inverseSide: 'courses' }
  },
  tableName: 'courses',
  name: 'course' // relations of other entities use this as their target
});

// courses.module.ts
@Module({
  imports: [
    TypeORMDBRepositoryModule.register({
      connectionName: Constants.DATA_DB_MODULE_CONNECTION_NAME,
      entityClass: DataDBCourseEntitySchema,
      dataModuleName: Constants.DATA_DB_MODULE_NAME
    })
  ],
  providers: [DataDBCoursesService],
  exports: [DataDBCoursesService]
})
export class DataDBCoursesModule {}

// courses.service.ts
@Injectable()
export class DataDBCoursesService extends TypeORMDBEntityService<DataDBCourse> {
  constructor(@Inject(Constants.RDB_ENTITY_REPOSITORY) repository: TypeORMDBRepository<DataDBCourse>) {
    super(repository, DataDBCourseEntitySchema);
  }
}
```

The base data entity service injects the config provider and the logger as properties, so the subclass passes only the query builder, the repository and the schema. The subclass still needs its own constructor, because Nest reads the types of the constructor parameters from the class that it creates.

Key things to keep in mind:
- The name of each entity schema constant ends with `EntitySchema`, such as `DataDBCourseEntitySchema`, in every data module type.
- The shared columns are in `apps/test/src/data/dbBase/entity/base.db.entity.ts`. A column with `deleteDate: true` turns on soft deletes for the entity.
- Relation names (`courseType`, `lessons`, ...) are what `include` refers to (see [Query filters](./query-filters.md)).
- Files named `*.subscriber.*` in an entity folder are added to the generated ormconfig as subscribers.
- The data module connects with `TypeORMDBModule.register({ connectionName, folderData, moduleClass, moduleName })`. 
- The module's config is `config.data.<moduleName>` and it has the following connection options:
  - `type` - the connection type. Can be `mysql`, `postgres`, `sqlite` or `aurora` (support for more sql DB types to be added).
  -`connectionName` - the unique name of the connection, generated automatically.
  - `failOnConnectionError` - default `true`. When `false`, a failed connection is logged and retried every minute
  - `typeormExtraOptions` - additional options for the typeorm constructor.
  - `relationColumnAliasesDepth` - how many levels of relations are walked for the aliased columns of the related entities (columns whose database name differs from their property name), so that filters like `courseType.name` use the database column. Default `5`; `0` walks none.
  - `settingsPerEntity.<entityName>` - the entity service settings of each entity, such as `processFiltersAllowedFieldsEnabled` and `processInputAllowedFieldsEnabled`.
- The credentials come from the environment, rather than the config file (see [Configuration](../Fundamentals/configuration.md)).

### Datasource files and migrations

TypeORM's CLI needs a datasource file per data module and environment. They're generated at the project root as `ormconfig-<module>-<env>.json` and `datasource-<module>-<env>.js`. There are 2 ways of generating them:
- on startup, when `NodeCApp.start` gets `generateOrmConfig: true` (with the default paths `src/data/<module>/{entities,migrations,seeds}`), or
- manually: `DATASOURCE_ENV=<env> MODULE_NAMES=<module> npm run generate:datasource-files:local` in `apps/test`.

Both ways generate the files only for the data modules whose type `ConfigProviderService.typeORMDataModuleTypes` lists: `aurora`, `mysql`, `postgres` and `sqlite`. The other types, such as ClickHouse and Redis, don't use TypeORM.

The datasource file loads the entities from the module's **built** index file (`dist/data/<module>/entities/<module>.entities.js`), and the migrations and `seeds/common` from `dist` too. Both files contain the database credentials in plain text - they're gitignored (`datasource*`, `ormconfig*`), so keep it that way.

Generating and running a migration is simple once you have the datasource files generated:

```bash
cd apps/test
# build the project to get the latest entities
npm run build
# generate the migration
DATASOURCE_ENV=local MIGRATION_NAME=src/data/db/migrations/AddCourseLevels npm run typeorm:migration:generate:db
# rebuild the project with the new migration
npm run build
# run the migration
DATASOURCE_ENV=local npm run typeorm:migration:run:db
```

When

## Redis and Valkey

Redis entities are plain schema objects from `@node-c/data-redis`:

```typescript
// courses.entity.ts
const defaultSchema = getDefaultEntitySchema(EntitySchemaColumnType.Integer, 'course');

export type DataCacheCourse = RedisEntity<number> & DataDBCourse;
export const DataCacheCourseEntitySchema: EntitySchema = {
  ...defaultSchema, // id (generated primary key), createdAt, updatedAt; name and storeKey = 'course'
  columns: {
    ...defaultSchema.columns,
    name: { type: EntitySchemaColumnType.String }
  }
};

// courses.module.ts
@Module({
  imports: [
    RedisEntityRepositoryModule.register<DataCacheCourse>({
      dataModuleName: Constants.DATA_CACHE_MODULE_NAME,
      schema: DataCacheCourseEntitySchema
    })
  ],
  providers: [DataCacheCoursesEntityService],
  exports: [DataCacheCoursesEntityService]
})
export class DataCacheCoursesEntityModule {}

// courses.service.ts
@Injectable()
export class DataCacheCoursesEntityService extends RedisEntityService<DataCacheCourse> {
  constructor(repository: RedisEntityRepositoryService<DataCacheCourse>) {
    super(repository);
  }
}
```

Schema fields:
- `name` - the entity name, used in errors and for `settingsPerEntity`
- `storeKey` - the key prefix for the entity's items
- `columns.<name>`:
  - `type` - `array`, `boolean`, `integer`, `object`, `string`, `timestampTz`, `uuidv4` or `uuidv7`
  - `primary` + `primaryOrder` (required for primary keys) - primary keys make up the item's key, in `primaryOrder` order
  - `generated` - generate the value on create: an incrementing counter for `integer` (stored under `increment<delimiter><storeKey><delimiter><column>`), a UUID v4 for `uuidv4` and a UUID v7 for `uuidv7`
  - `createDate` - a save sets the current date on this column when the item leaves it out, and an update keeps the stored date (see [Redis / Valkey](./redis.md))
  - `updateDate` - every save, including an update, sets the current date on this column, even when the item has its own (see [Redis / Valkey](./redis.md))
  - `isHashTag` - wraps this primary key's value in braces in the item's key, so that Redis Cluster puts all items with the same value into one hash slot (see [Redis / Valkey](./redis.md#cluster-and-sentinel)). Only one primary key column of a schema can have it
  - `isInnerPrimary` - identifies items inside an `isArray` entity, which needs at least one such column
  - `validationProperties` - class-validator schema properties, checked when `validationSettings.isEnabled` is set (see [Redis / Valkey](./redis.md)). The supported types are `isDefined`, `nestedValidation`, `conditionalValidation` (with the condition function as its first constraint), `promiseValidation` and `whitelistValidation`, with their `always`, `each`, `groups` and string `message` options. Any other type, such as `isString`, fails at startup, since class-validator doesn't run it from a schema
- `isArray` - each key holds an array of items (e.g. all of a user's tokens of one type)
- `nestedObjectContainerPath` - the items are stored inside an object, at this path

The data module connects with `RedisEntityModule.register({ folderData, moduleClass, moduleName })`. Its config is `config.data.<moduleName>` - see [Redis / Valkey](./redis.md) for the options and how keys are built.

## ClickHouse

```typescript
// userLoginLogs.entity.ts
export interface DataAuditUserLoginLog extends GenericObject {
  datetime: string;
  userId: number;
}

export const DataAuditUserLoginLogEntitySchema: ClickHouseDBEntitySchema<DataAuditUserLoginLog> = {
  options: {
    columns: {
      datetime: { createDate: true, type: ClickHouseDBEntitySchemaColumnType.DateTime },
      userId: { type: ClickHouseDBEntitySchemaColumnType.BigInteger }
    },
    tableName: 'userLoginLogs',
    name: 'userLoginLog'
  }
};

// userLoginLogs.module.ts
@Module({
  imports: [
    ClickHouseDBRepositoryModule.register({
      entitySchema: DataAuditUserLoginLogEntitySchema,
      dataModuleName: Constants.DATA_AUDIT_MODULE_NAME
    })
  ],
  providers: [DataAuditUserLoginLogsService],
  exports: [DataAuditUserLoginLogsService]
})
export class DataAuditUserLoginLogsModule {}

// userLoginLogs.service.ts - same shape as the TypeORM one
export class DataAuditUserLoginLogsService extends ClickHouseDBEntityService<DataAuditUserLoginLog> {
  constructor(@Inject(Constants.RDB_ENTITY_REPOSITORY) repository: ClickHouseDBRepository<DataAuditUserLoginLog>) {
    super(repository, DataAuditUserLoginLogEntitySchema);
  }
}
```

- `create` and `bulkCreate` return the rows that they insert, because a ClickHouse insert itself returns only a query summary.
- ClickHouse's `DateTime` columns don't accept ISO strings, which have a `T` and milliseconds. The repository formats the `Date` objects and the ISO strings of the `DateTime` columns as `YYYY-MM-DD hh:mm:ss` before each insert, and it sets the current date on the `createDate` columns that the data leaves out. The returned rows have the formatted values.
- A `UUIDV4` or `UUIDV7` column with `generated: true`, such as the `UUIDV7` `id` of the entity audit logs, gets a UUID of that version when the data leaves it out.
- The data module connects with `ClickHouseDBModule.register({ folderData, moduleClass, moduleName })`, with `type: 'clickhouse'` in its config.
- There are no migrations for ClickHouse - create the tables yourself (the e2e global setup does it with plain SQL).
- `orderBy` fields are checked against the schema's columns, so every column you sort by must be in the schema.
- `nullable: true` marks the columns that are `Nullable` in the table. It only describes the table, because the package doesn't create or validate the columns.
- `deleteDate: true` marks the column that a soft delete sets, which makes `delete` a soft delete. The soft deletes need a `MergeTree` table with two settings (see [ClickHouse](./clickhouse.md)).

## Using the entity

1. Inject the entity service into a domain entity service - as the main data service, or as an additional one (e.g. `{ cache: DataCacheCoursesEntityService }`). See [Domain services](../Overview/domain-services.md).
2. For RDB entities, add a migration and rebuild before running it.
3. Add the API controller (see [Controllers](../Overview/controllers.md)) and its permissions (see [Access Control](../Security/access-control.md)).

> [!TIP]
> The [First steps](../first-steps.md) tutorial walks through this page end to end for one SQLite entity - schema, module, service, datasource files and the first migration.

---

Previous: [Core utilities](../Fundamentals/core-utilities.md) · Next: [Query filters](./query-filters.md)
