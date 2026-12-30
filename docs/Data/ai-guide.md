# AI Guide - Data

Checklists for working with the data layer. See the [main AI guide](../ai-guide.md) for the repo map and conventions.

## Key files

| Concern | File |
|---|---|
| Filters → SQL | `packages/data-rdb/src/sqlQueryBuilder/rdb.sqlQueryBuilder.service.ts` |
| RDB find/update/delete, error mapping | `packages/data-rdb/src/entity/rdb.entity.service.ts` |
| Option types (public and private) | `packages/core/src/data/entityService/data.entity.service.definitions.ts` |
| ClickHouse query builders | `packages/data-clickhouse/src/ormQueryBuilder/`: `clickhouse.baseQueryBuilder.ts` builds the where clause, `clickhouse.selectQueryBuilder.ts` reads, and `clickhouse.writeQueryBuilder.ts` runs the deletes |
| Redis lookups, schema handling | `packages/data-redis/src/entityRepository/redis.entity.repository.service.ts` |
| Redis keys, hashmap vs keys, TTL | `packages/data-redis/src/store/redis.store.service.ts` |
| Datasource/ormconfig generation | `packages/core/src/common/configProvider/configProvider.service.ts` (`generateOrmconfig`) |
| Entity examples (reference app) | `apps/test/src/data/db/entities/courses`, `apps/test/src/data/cache/entities/courses`, `apps/test/src/data/audit/entities/userLoginLogs` |

## Which storage supports what

| | RDB (TypeORM) | ClickHouse | Redis / Valkey |
|---|---|---|---|
| create / bulkCreate | yes | yes | yes |
| find / findOne / count | yes | yes | yes (by primary keys, or a scan) |
| update | yes | no | yes, primary keys required by default |
| delete | yes | yes, on a `MergeTree` table | yes, primary keys required by default |
| include (joins) | yes | no | no |
| soft delete | yes, if the entity has a deleted column | yes, if the entity has a `deleteDate` column and a `MergeTree` table with the lightweight update settings | no |

## Encapsulation

The data service encapsulates its repository, and the repository encapsulates the store. A data service uses only its own repository - never the store - and never injects another data service. Logic that combines several data services, including a transaction across them, belongs in a domain service (see [Layers and modules](../Overview/layers.md#encapsulation)).

## Before adding an entity

1. Follow the export name suffixes - `...Entity` (TypeORM schema), `...Module`, `...Service` - and export all of them from the data module's index file.
2. TypeORM: use `EntitySchema`, spread `DBEntitySchema.columns` for the shared columns, and give the entity a `name` - other entities' relations target it.
3. Redis: every primary key needs `primaryOrder`. If items must expire on a server older than Redis 7.4 / Valkey 9.0, set `useHashmap: false` on the data module, since hash field TTLs need `HEXPIRE`.
4. ClickHouse: create the table yourself - there are no migrations - and list every column you filter or sort by in the schema.
5. Rebuild and generate the datasource files before generating a migration.

## Before writing a query or a filter

1. Every relation used in `filters`, `select` or `orderBy` must also be in `include`.
2. No `null` inside value arrays (`[null, 1]` throws, with or without `$or`). Combine separate filter objects instead: `{ $or: [{ field: null }, { field: [1, 2] }] }`.
3. `$between` takes exactly two values.
4. `withDeleted` is a private option - pass it as the second argument to the data service, not in the options.

## Before writing a migration or a seed

1. Read the later migrations - tables and columns have been renamed.
2. Use a timestamp later than everything the file depends on - migrations and seeds run together, in timestamp order.
3. No explanatory or numbering comments in the data.
4. Seed data is raw SQL and JSON columns are strings - escape backslashes twice in regexes (`\\\\.` in the TS source for `\.`).
5. Rebuild `apps/test` - migrations and seeds run from `dist`.

## Things that are easy to get wrong

- Cached data isn't invalidated by direct database changes (seeds, SQL) - flush Valkey or wait for the TTL.
- ClickHouse has no update - a default update route always fails. Its deletes are lightweight `DELETE FROM` and `UPDATE` statements, which need a `MergeTree` table, and the soft deletes also need two table settings.
- A data entity service uses its data as its types describe it: an array in `bulkCreate` and an object in `create` and `update`. Don't add `Array.isArray` checks for shapes that the types exclude, and don't cast the result of `processObjectAllowedFields`, which returns the shape that it received.
- Access control can change `include` and `filters` before they reach the data layer - check the permission's input rules when results differ from the request.
