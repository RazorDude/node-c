# Relational Databases (RDB / TypeORM)

Relational databases are the main storage of most NodeC apps. `@node-c/data-rdb` has the storage-agnostic RDB entity service (`RDBEntityService`) and the SQL query builder that turns [query filters](./query-filters.md) into SQL, and `@node-c/data-typeorm` plugs TypeORM in as the implementation. The reference app uses MySQL for its main (`db`) and configs (`dbConfigs`) databases. To define an entity, see [Defining entities](./entities.md).

## Supported databases

| `type` in the data module config | Driver package (install it in your app) | Notes |
|---|---|---|
| `mysql` | `mysql2` | |
| `aurora` | `mysql2` | treated as MySQL; the generated ormconfig turns `synchronize` on |
| `postgres` | `pg` | `RETURNING` is used for `returnData` updates |
| `sqlite` | `better-sqlite3` (v12) | needs no server - `database` is the file path. Passed to TypeORM as `better-sqlite3`. `$contains` isn't supported |

SQLite is the quickest way to start:

```typescript
data: {
  db: { connectionName: 'db_connection', database: 'my-app.sqlite', type: RDBType.SQLite }
}
```

> [!WARNING]
> `better-sqlite3` installs a native binding in an install script. npm 12 blocks install scripts that aren't approved - approve it once with `npm install-scripts approve better-sqlite3` (or add it to `allowScripts` in `package.json`) and run `npm rebuild better-sqlite3`.

## Behaviour

- **Soft delete.** For entities with a deleted column (e.g. `deletedAt`), `delete` soft-deletes by default (`softDelete` defaults to `true`; pass `false` for a hard delete). Finds, counts and updates exclude soft-deleted rows unless the private option `withDeleted: true` is passed (not available through the REST API). Relation joins also exclude soft-deleted related rows, unless the relation is listed in the `withDeletedPerRelation` private option of `count`, `find` or `findOne`.
- **Hidden columns.** A column with `select: false` in the entity schema, such as a password, is left out of every query. `find` and `findOne` add the hidden columns of the entity to the selection with `addSelect` when the private option `withHiddenData: true` is passed, so the `select` option and the included relations stay as they are. Without `withHiddenData`, a `select` option that names a hidden column of the entity or of an included relation, such as `password` or `users.password`, throws `The hidden field <field> can't be selected.` (400 through the REST API), because a selection that names a hidden column loads it.
- **Update and delete** require at least one filter (`At least one filter field for update is required.` / `... for deletion is required.`), and update also needs at least one field to update: a column or a many-to-many field (see [Many-to-many fields](#many-to-many-fields)).
  - When the filters use relation fields, `returnOriginalItems` is set, or an update has many-to-many fields, they first find the matching rows and then run the update/delete filtered by the found primary keys. If nothing matches, they return early with `count: 0` (and empty `items`/`originalItems`, if requested).
  - Otherwise, the update/delete runs directly with the parsed filters.
- **Errors.** Only some database errors are mapped to `ApplicationError`s with status 400:
  - `ER_DUP_ENTRY`, `ER_NO_DEFAULT_FOR_FIELD`, `ER_NO_REFERENCED_ROW`, `ER_NO_REFERENCED_ROW_2`, `SQLITE_CONSTRAINT` and its `_CHECK`, `_FOREIGNKEY`, `_NOTNULL`, `_PRIMARYKEY` and `_UNIQUE` variants → `[RBDEntityService][<CODE>]: <message>.`

## Transactions

All RDB methods except `count` accept an optional `transactionManager` (a TypeORM `EntityManager`) in their options, and `forceTransaction: true` to open one if none is given. `count` accepts only `transactionManager`, because a single `SELECT COUNT(*)` statement reads one consistent snapshot without a transaction of its own.

To run the operations of several data services in one transaction, a domain service opens it with the `transaction(run)` method of one of its RDB data services and passes the `transactionManager` to each data service call. `transaction` passes the manager to `run`, commits when `run` succeeds and rolls back when `run` throws. The manager works with every data service of the same data module. Combining the writes of several data services is business logic, so it belongs in the domain service. Data services never inject each other (see [Layers and modules](../Overview/layers.md#encapsulation)). From the delegated courses domain service of the reference app, which creates the new lessons of a course in the course's transaction:

```typescript
const createResult = await dataEntityService.transaction(async (transactionManager) => {
  const courseLessons: Partial<DBEntity>[] = [];
  const newLessons: Partial<DBEntity>[] = [];
  for (const lesson of lessons) {
    const { id } = lesson;
    if (typeof id === 'undefined') {
      newLessons.push(lesson);
      continue;
    }
    courseLessons.push({ id });
  }
  if (newLessons.length > 0) {
    const createdLessons = await lessonsService.bulkCreate(newLessons, { transactionManager });
    for (const createdLesson of createdLessons) {
      courseLessons.push({ id: createdLesson.id });
    }
  }
  const createOptions: DomainCreateOptions<CreateOptions> = { ...options, transactionManager };
  return await super.create({ ...data, lessons: courseLessons }, createOptions, privateOptions);
});
```

ClickHouse has no transactions: its `transaction` runs `run` directly, without a rollback.

Inside a data service, a method that runs several of its own operations opens the transaction once and passes the manager down:

```typescript
async update(data: DataDBCoursesUpdateData, options: UpdateOptions): Promise<DataUpdateResult<DataDBCourse>> {
  const { transactionManager } = options || {};
  if (!transactionManager) {
    return this.repository.manager.transaction((tm) => this.update(data, { ...(options || {}), transactionManager: tm }));
  }
  const updateResult = await super.update(data, options);
  // ... more queries with { transactionManager }
  return updateResult;
}
```

`create`, `bulkCreate` and `update` open a transaction on their own when the data has many-to-many fields.

## Many-to-many fields

`create`, `bulkCreate` and `update` save the entity's many-to-many relations together with its columns. The value of a many-to-many field is an array of relation items (`DataRelationItem`), each with the related entity's primary key:

```typescript
await coursesService.update(
  { lessons: [{ id: 9 }, { deleted: true, id: 7 }], name: 'Cooking 101' },
  { filters: { id: 1 } }
);
```

- An item without `deleted` adds a row to the junction table, and an item with `deleted: true` removes one. The relations that aren't in the array stay as they are. If the same pair is both added and removed in one call, it's only removed.
- The junction table and its columns come from the entity's TypeORM metadata, so they work on both sides of the relation (e.g. `course.lessons`, where the junction table is defined, and `user.assignedRoles`, where it's defined on the other side).
- The columns and the junction rows are saved in one transaction. If a junction row can't be written, because the related entity doesn't exist or the pair already exists, nothing is saved and the call fails with a 400 (`ER_NO_REFERENCED_ROW_2` or `ER_DUP_ENTRY`).
- An update can have only many-to-many fields. It then finds the items that match the filters and only changes their junction rows. With `returnData` or `returnOriginalItems`, it returns the found items.
- An update with columns and many-to-many fields finds the matching items before it updates the columns, since the update can change the fields of the filters.
- Many-to-many fields are allowed input even when `processInputAllowedFieldsEnabled` is on. Use the access control's `allowedInputData` to restrict them.
- A many-to-many field whose value isn't an array fails with a 400.

The protected `processManyToMany` method writes the junction rows. It takes the junction table, the column mappings and the items, and needs a `transactionManager`.

## Migrations and seeds

- Migrations live in `apps/test/src/data/<module>/migrations`, seeds in `apps/test/src/data/<module>/seeds/common`.
- Both run from `dist` and are ordered by their timestamp prefix, so a seed runs between the migrations around it. **Rebuild `apps/test` after changing either.**
- Generate the datasource files for an environment with `DATASOURCE_ENV=<env> MODULE_NAMES=<module> npm run generate:datasource-files:local`, then run `npm run typeorm:migration:run:<module>` (both in `apps/test`). See [Defining entities](./entities.md#datasource-files-and-migrations) for generating migrations, and the [Seeding data recipe](../Recipes/seeding-data.md) for seeds.

> [!TIP]
> Seed data is raw SQL, and JSON columns are inserted as strings - escape backslashes twice in regexes (`\\\\.` in the TypeScript source for `\.`).

---

Previous: [Query filters](./query-filters.md) · Next: [Redis / Valkey](./redis.md)
