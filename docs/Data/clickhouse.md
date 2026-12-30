# ClickHouse

`@node-c/data-clickhouse` is meant for append-mostly data such as audit logs. For example, in the reference app, it stores `userLoginLogs` in the audit database. `ClickHouseDBEntityService` extends the RDB entity service, so filters work the same way (see [Query filters](./query-filters.md)). To define an entity, see [Defining entities](./entities.md).

## Supported operations

- `create`/`bulkCreate` (inserts through the client's `insert`), `find`, `findOne`, `count`. `create` and `bulkCreate` return the inserted rows, because the insert itself returns only a query summary.
- Before each insert, the repository formats the `Date` objects and the ISO strings of the `DateTime` columns as `YYYY-MM-DD hh:mm:ss`, which is the format that ClickHouse accepts. It also sets the current date on the `createDate` columns that the data leaves out.
- The repository also generates a UUID for each `UUIDV4` or `UUIDV7` column with `generated: true` that the data leaves out: a v4 UUID for `UUIDV4` and a v7 UUID for `UUIDV7`, from `node:crypto`, the same way that the Redis repository generates the `generated` primary keys. ClickHouse has no auto-increment, so `generated` works only on these two column types.
- `delete` is a soft delete when the entity has a column with `deleteDate: true`. It sets that column to the current date on the rows that the filters match, also on the ones that a soft delete marked before, with a lightweight `UPDATE ... SET` statement. The next read already leaves these rows out. A lightweight update needs a table of the `MergeTree` family that was created with the settings `enable_block_number_column = 1` and `enable_block_offset_column = 1`.
- `delete` with `softDelete: false`, or on an entity without a `deleteDate` column, is a hard delete. It removes the rows that the filters match, also the ones that a soft delete marked before, with a lightweight `DELETE FROM` statement, which needs a `MergeTree` table.
- ClickHouse doesn't report how many rows a write changed. The returned `count` of a delete comes from a count of the rows that the filters match, which runs just before the write, so it misses the rows that change between the two statements.
- A delete with `returnOriginalItems` on an entity without primary keys, such as the login logs, runs by the filters, instead of by the primary keys of the rows that it found.
- `find`, `findOne` and `count` leave out the deleted rows, unless the private options set `withDeleted`.
- `find` and `findOne` read every column of the schema, except the ones with `select: false`. The `select` option reads only the columns that it names, and the private option `withHiddenData` adds the hidden columns. A selected field that isn't a column of the schema throws `Method ClickHouseSelectQueryBuilder.select received an invalid field: <field>.` (400 through the REST API).
- Not implemented: `leftJoinAndSelect` (so no `include`) and `update`. Calling them throws `Method ClickHouseSelectQueryBuilder.<name> not implemented.` (400 through the REST API).

## Queries

- Filter values are sent as typed `query_params` (`{name:Type}` placeholders), never interpolated into the SQL.
- Parameter names are validated against a safe pattern.
- `orderBy` fields are checked against the entity's schema columns.
- `skip`/`take` (from `page`/`perPage`) must be non-negative integers.
- The find options have no aggregate functions. A data service runs such a query with the `query(query, params)` method of its repository, and the values go in `params`. The `getStatistics` method of the reference app's `userLoginLogs` data service does this.

> [!WARNING]
> There are no updates. A default `PATCH` route on ClickHouse-backed data always fails - leave it out of the controller's DTOs or `defaultRouteMethods`. The deletes fail on a table that isn't a `MergeTree` table, and the soft deletes also fail on a table without the two settings above.

> [!TIP]
> ClickHouse tables aren't created by migrations - create them yourself (the e2e global setup does it with plain SQL). See the [Audit logs recipe](../Recipes/audit-logs.md) for a complete example.

---

Previous: [Redis / Valkey](./redis.md) · Next: [Authentication](../Security/authentication.md)
