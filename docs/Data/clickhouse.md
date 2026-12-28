# ClickHouse

`@node-c/data-clickhouse` is meant for append-mostly data such as audit logs. For example, in the reference app, it stores `userLoginLogs` in the audit database. `ClickHouseDBEntityService` extends the RDB entity service, so filters work the same way (see [Query filters](./query-filters.md)). To define an entity, see [Defining entities](./entities.md).

## Supported operations

- `create`/`bulkCreate` (inserts through the client's `insert`), `find`, `findOne`, `count`. `create` and `bulkCreate` return the inserted rows, because the insert itself returns only a query summary.
- Before each insert, the repository formats the `Date` objects and the ISO strings of the `DateTime` columns as `YYYY-MM-DD hh:mm:ss`, which is the format that ClickHouse accepts. It also sets the current date on the `isCreationDate` columns that the data leaves out.
- The repository also generates a UUID for each `UUIDV4` or `UUIDV7` column with `generated: true` that the data leaves out: a v4 UUID for `UUIDV4` and a v7 UUID for `UUIDV7`, from `node:crypto`, the same way that the Redis repository generates the `generated` primary keys. ClickHouse has no auto-increment, so `generated` works only on these two column types.
- Not implemented: `select`, `leftJoinAndSelect` (so no `include`), `update`, `delete`, `softDelete`. Calling them throws `Method ClickHouseSelectQueryBuilder.<name> not implemented.` (400 through the REST API).

## Queries

- Filter values are sent as typed `query_params` (`{name:Type}` placeholders), never interpolated into the SQL.
- Parameter names are validated against a safe pattern.
- `orderBy` fields are checked against the entity's schema columns.
- `skip`/`take` (from `page`/`perPage`) must be non-negative integers.
- The find options have no aggregate functions. A data service runs such a query with the `query(query, params)` method of its repository, and the values go in `params`. The `getStatistics` method of the reference app's `userLoginLogs` data service does this.

> [!WARNING]
> There are no updates or deletes. A default `DELETE` route on ClickHouse-backed data always fails - leave it out of the controller's DTOs or `defaultRouteMethods`.

> [!TIP]
> ClickHouse tables aren't created by migrations - create them yourself (the e2e global setup does it with plain SQL). See the [Audit logs recipe](../Recipes/audit-logs.md) for a complete example.

---

Previous: [Redis / Valkey](./redis.md) · Next: [Authentication](../Security/authentication.md)
