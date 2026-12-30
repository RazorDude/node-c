# Audit Logs with ClickHouse

Store high-volume, append-only records - login logs, events, metrics - in ClickHouse, and read them through the same filters and REST routes as any other entity. The reference app logs every local login to `userLoginLogs` and exposes the logs at `GET /userLoginLogs`.

Files: `apps/test/src/data/audit`, `apps/test/src/domain/iam/services/authenticationUserLocal`, `apps/test/src/api/coursePlatformDelegated/controllers/userLoginLogs`.

## 1. Create the table

ClickHouse tables aren't created by migrations. The e2e setup creates this one with plain SQL:

```sql
create table <database>.userLoginLogs (
  datetime datetime not null,
  deletedAt Nullable(DateTime),
  durationInSeconds Float64 not null,
  mfaUsed Bool not null,
  requestId Nullable(String),
  userId bigint unsigned not null
) engine MergeTree order by datetime
settings enable_block_number_column = 1, enable_block_offset_column = 1
```

The `deletedAt` column makes the deletes soft deletes, which keep the logs for an audit. The soft delete runs a lightweight `UPDATE` statement, which needs the `MergeTree` engine and the two settings.

## 2. Add the data module and entity

```typescript
// src/data/audit/audit.module.ts
@Module({})
export class DataAuditModule extends ClickHouseDBModule {
  static register(): DynamicModule {
    return ClickHouseDBModule.register({ folderData: FolderData, moduleClass: DataAuditModule, moduleName: 'audit' });
  }
}

// src/data/audit/entities/userLoginLogs/userLoginLogs.entity.ts
export const DataAuditUserLoginLogEntitySchema: ClickHouseDBEntitySchema<DataAuditUserLoginLog> = {
  options: {
    columns: {
      datetime: { createDate: true, type: ClickHouseDBEntitySchemaColumnType.DateTime },
      deletedAt: { deleteDate: true, nullable: true, type: ClickHouseDBEntitySchemaColumnType.DateTime },
      durationInSeconds: { type: ClickHouseDBEntitySchemaColumnType.Double },
      mfaUsed: { type: ClickHouseDBEntitySchemaColumnType.Boolean },
      requestId: { nullable: true, type: ClickHouseDBEntitySchemaColumnType.Varchar },
      userId: { type: ClickHouseDBEntitySchemaColumnType.BigInteger }
    },
    tableName: 'userLoginLogs',
    name: 'userLoginLog'
  }
};
```

Config: `data: { audit: { type: RDBType.ClickHouse } }`, with the connection details from the environment (`DATA_AUDIT_MODULE_TYPE=RDB`, `DATA_AUDIT_HOST`, ...). The entity module and service are in [Defining entities](../Data/entities.md#clickhouse).

## 3. Write a log entry

Inject the data service wherever the event happens - here, after a successful local login:

```typescript
async complete(data: CompleteData, options: CompleteOptions): Promise<CompleteResult> {
  const { logger, userLoginLogsService } = this;
  const startTime = performance.now();
  const result = await super.complete(data, options);
  await userLoginLogsService.create({
    durationInSeconds: (performance.now() - startTime) / 1000,
    mfaUsed: result.mfaUsed,
    requestId: logger.getRequestId(),
    userId: options.context.id
  });
  return result;
}
```

The request id connects the entry with the lines that the app logged for the same request.

The ClickHouse repository sets the `datetime` to the current date, because the column has `createDate: true`, and `create` returns the inserted row (see [Defining entities](../Data/entities.md#clickhouse)).

> [!WARNING]
> ClickHouse's `DateTime` doesn't accept ISO strings, which have a `T` and milliseconds. The repository formats the `Date` objects and the ISO strings of the `DateTime` columns as `YYYY-MM-DD hh:mm:ss` before it inserts them, so pass one of those or a value that already has that format.

## 4. Read the logs over HTTP

A domain service and a controller, exactly as for any other entity - with only the routes ClickHouse supports enabled:

```typescript
super(domainEntityService, RESTAPIEntityController.getDefaultDtos<DataAuditUserLoginLog>(), logger, reflector, ['find']);
```

```bash
curl -g 'localhost:2070/userLoginLogs?filters[userId]=2&orderBy[datetime]=desc' -H "authorization: Bearer $TOKEN"
```

> [!TIP]
> The reference app adds a permission so that non-admin users can only read their own logs: `inputDataFieldName: 'query.filters.userId'`, `userFieldName: 'id'`. See [Adding a permission](./adding-a-permission.md).

---

Previous: [Caching with Redis](./caching.md) · Next: [Adding a permission](./adding-a-permission.md)
