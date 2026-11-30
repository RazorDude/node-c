# Redis / Valkey

`@node-c/data-redis` stores entities as key-value data. For example, the reference app uses it as a cache in front of the RDB services (the `cache` data service) and to store auth data (tokens and login step data, in `cacheAuth`). To define a Redis entity, see [Defining entities](./entities.md).

## How items are stored and queried

An item's **handle** is built from the entity's `storeKey` and its primary key values, in `primaryOrder` order:

```
<entity storeKey><delimiter><pk0><delimiter><pk1>...      e.g. token-5-access
```

Where the item is saved depends on the data module's `useHashmap` setting, which defaults to `true`.

With `useHashmap: true`, the data module keeps all of its items in a single Redis hash, and the name of that hash is the module's `storeKey`. Each item is saved as a field of the hash - the field's name is the item's handle, and the field's value is the item itself. TTLs are **not applied** in this mode, so the items never expire.

With `useHashmap: false`, every item is saved under its own Redis key. The key is made of the module's `storeKey`, the delimiter and the item's handle (`<module storeKey><delimiter><handle>`). In this mode, the TTL is applied to each key with `EXPIRE`, in seconds.

Here's how querying and filtering works on the redis repository & store level (the sub-layer after the redisEntityService methods):

```mermaid
flowchart LR
  F[find with filters] --> PK{all primary keys<br/>given as values?}
  PK -- yes --> GET[GET each handle directly]
  PK -- "no, individualSearch: false" --> SCAN["SCAN with * wildcards<br/>for the missing keys"]
  PK -- "no, individualSearch: true" --> ERR[Error: primary key required]
  GET --> FLT[Apply the non-primary-key filters<br/>to the loaded items]
  SCAN --> FLT
```

## Configuration

`config.data.<moduleName>`:

| Option | Meaning |
|---|---|
| `type` | `redis` or `valkey` |
| `storeKey` | The module's key prefix (or the hash name, with `useHashmap`) |
| `storeDelimiter` | Separator used in keys. Default `-` |
| `useHashmap` | See above. Default `true` |
| `defaultTTL` | Item TTL in seconds (only without `useHashmap`) |
| `defaultIndividualSearchEnabled` | Default for `individualSearch` |
| `settingsPerEntity.<entityName>` | Per-entity settings: `ttl` and `defaultIndividualSearchEnabled` (overriding the module's values), `validationSettings` and the allowed-fields settings |
| `settingsPerEntity.<entityName>.validationSettings.isEnabled` | Validate the items against the schema's `validationProperties` on create and update |
| `settingsPerEntity.<entityName>.validationSettings.whitelistProperties` | Remove the item fields that aren't columns of the schema before saving |
| `settingsPerEntity.<entityName>.validationSettings.throwErrorOnExtraProperies` | Reject items with fields that aren't columns of the schema |
| `settingsPerEntity.<entityName>.validationSettings.forbidUnknownValues` | class-validator's `forbidUnknownValues`. Set it to `false` for columns with `nestedValidation`, since nested plain objects have no validation metadata |
| `clusterMode` | Connect to a Redis cluster |
| `sentinelMode`, `sentinelMasterName`, `sentinelRole`, `usePasswordForSentinelPassword` | Connect through Sentinel |
| `failOnConnectionError` | Fail startup when the connection fails |

The host, port, user, password and sentinel password come from the environment (see [Configuration](../Fundamentals/configuration.md)).

## Behaviour

- **Primary keys required.** `update` and `delete` require the primary key filters by default (`requirePrimaryKeys: true`). Without them, the call fails with `The primary key field <name> is required when requirePrimaryKeys is set to true.`
- **`individualSearch`** (defaults to the repository's setting) - when enabled, every item is read directly by its handle, built from the primary key filters, and all primary keys are required. If a primary key filter is an array of values, a separate handle is built for each of the values. When disabled, missing or array primary keys become `*` wildcards and the store is scanned with a cursor.
- `find` needs either `filters` or `findAll: true`. Non-primary-key filters are applied to the loaded items.
- **Generated primary keys** - `integer` keys use a counter stored at `increment<delimiter><storeKey><delimiter><column>`; `uuidv4` keys get a new UUID (with `-` replaced by `_` when the delimiter is `-`). `isArray` entities need their primary keys provided.
- Transactions use a `transactionId` (Redis `MULTI`), not a transaction manager.
- Typically used through multi-data-service options - e.g. `dataServices: ['cache', 'main']` with `saveAdditionalResultsInFirstService` - see [Multiple data services](../Fundamentals/multiple-data-services.md).

> [!WARNING]
> With the default `useHashmap: true`, nothing expires - set `useHashmap: false` for anything that relies on a TTL, such as tokens and caches.

> [!TIP]
> Cached data isn't invalidated by changes made directly in the database (seeds, SQL). Flush Redis/Valkey, or wait for the TTL.

---

Previous: [Relational databases](./rdb.md) · Next: [ClickHouse](./clickhouse.md)
