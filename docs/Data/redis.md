# Redis / Valkey

`@node-c/data-redis` stores entities as key-value data. For example, the reference app uses it as a cache in front of the RDB services (the `cache` data service) and to store auth data (tokens and login step data, in `cacheAuth`). To define a Redis entity, see [Defining entities](./entities.md).

## How items are stored and queried

An item's **handle** is built from the entity's `storeKey` and its primary key values, in `primaryOrder` order:

```
<entity storeKey><delimiter><pk0><delimiter><pk1>...      e.g. token-5-access
```

Where the item is saved depends on the data module's `useHashmap` setting, which defaults to `true`.

With `useHashmap: true`, the data module keeps all of its items in a single Redis hash, and the name of that hash is the module's `storeKey`. Each item is saved as a field of the hash - the field's name is the item's handle, and the field's value is the item itself. In this mode, the TTL is applied to each field with `HEXPIRE`, which needs Redis 7.4+ or Valkey 9.0+.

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

| Option | Description |
|---|---|
| `clusterMode` | Connect to a Redis cluster |
| `defaultIndividualSearchEnabled` | Default for `individualSearch` |
| `defaultTTL` | Item TTL in seconds |
| `failOnConnectionError` | Fail startup when the connection fails |
| `sentinelMode`, `sentinelMasterName`, `sentinelRole`, `usePasswordForSentinelPassword` | Connect through Sentinel |
| `settingsPerEntity.<entityName>` | Per-entity settings: `ttl` and `defaultIndividualSearchEnabled` (overriding the module's values), `validationSettings` and the allowed-fields settings |
| `settingsPerEntity.<entityName>.validationSettings.forbidUnknownValues` | class-validator's `forbidUnknownValues`. Set it to `false` for columns with `nestedValidation`, since nested plain objects have no validation metadata |
| `settingsPerEntity.<entityName>.validationSettings.isEnabled` | Validate the items against the schema's `validationProperties` on create and update |
| `settingsPerEntity.<entityName>.validationSettings.throwErrorOnExtraProperies` | Reject items with fields that aren't columns of the schema |
| `settingsPerEntity.<entityName>.validationSettings.whitelistProperties` | Remove the item fields that aren't columns of the schema before saving |
| `storeDelimiter` | Separator used in keys. Default `-` |
| `storeKey` | The module's key prefix (or the hash name, with `useHashmap`) |
| `type` | `redis` or `valkey` |
| `useHashmap` | See above. Default `true` |

The host, port, user, password and sentinel password come from the environment (see [Configuration](../Fundamentals/configuration.md)).

## Behaviour

- **Primary keys required.** `update` and `delete` require the primary key filters by default (`requirePrimaryKeys: true`). Without them, the call fails with `The primary key field <name> is required when requirePrimaryKeys is set to true.`
- **`individualSearch`** (defaults to the repository's setting) - when enabled, every item is read directly by its handle, built from the primary key filters, and all primary keys are required. If a primary key filter is an array of values, a separate handle is built for each of the values. When disabled, missing or array primary keys become `*` wildcards and the store is scanned with a cursor.
- `find` needs either `filters` or `findAll: true`. Non-primary-key filters are applied to the loaded items.
- **Pagination** counts the items that match the filters. Every page is read from the start of the store (or of the handle list, with `individualSearch`) until `page * perPage + 1` matches are found, so deep pages cost more than early ones. With `individualSearch: false`, the order is the order of the store's `SCAN`, which stays the same only while the stored data doesn't change.
- **Generated primary keys** - `integer` keys use a counter stored at `increment<delimiter><storeKey><delimiter><column>`, which the store raises in one command, so simultaneous creates never get the same key; `uuidv4` and `uuidv7` keys get a new UUID of that version from `node:crypto` (with `-` replaced by `_` when the delimiter is `-`). An item created with an explicit primary key above the counter moves the counter past it. `isArray` entities need their primary keys provided.
- **`onConflict`.** When a stored item already has the primary keys of a new item, `onConflict` decides: an error (the default), `update` (merge the new values into the stored item) or `doNothing` (keep the stored item and write nothing). With `doNothing`, the call doesn't return the item, so `create` returns `undefined` and `bulkCreate` leaves the item out of its result.
- **Simultaneous creates.** `onConflict` also applies to the write itself. Unless it's `update`, the store writes the item only if its handle is still missing (`SET ... NX`, or `HSETNX` with `useHashmap`). When several creates use the same primary keys at the same moment, exactly one of them writes its item. With the default `onConflict`, the others fail with the `Unique Error`, and with `doNothing` they write and return nothing. This makes an entity usable as a lock: a create with the default `onConflict` either stores the lock or fails. The `importLocks` entity of the reference app works this way. The guarantee doesn't cover saves inside a transaction, `isArray` entities and `onConflict: update`, which read the stored item first and then write.
- **Creation dates.** A save sets the current date on the `createDate` columns that the item leaves out, before the validation. When `update`, or a save with `onConflict: update`, merges an item into a stored item, the stored creation dates stay, even when the item has its own. This applies to the inner items of `isArray` entities too.
- **Update dates.** Every save sets the current date on the `updateDate` columns, before the validation, and it replaces the date that the item or the stored item has. So a created item has the same creation and update date, and an update moves the update date forward. Redis deletes the items, so the schema has no deletion date column. The reference app's `getDefaultEntitySchema` (`apps/test/src/data/cacheBase/entity/base.redis.entity.ts`) gives `createdAt` with `createDate` and `updatedAt` with `updateDate`.
- **Items of `isArray` entities.** The items are stored as inner items: in an array stored under the handle, or in the array that the schema's `nestedObjectContainerPath` points to inside the stored value (for example `tournaments.data` in `{ "tournaments": { "data": [...] } }`, which is how the reference app's `userTournamentsProgress` entity stores the tournament progress of a user). The inner items are matched by the values of their `isInnerPrimary` columns, and the rest of the stored value is kept.
  - An `isArray` schema needs at least one `isInnerPrimary` column. Without one, the repository fails at startup.
  - `create` adds the item to the array, and creates the array (and the path to it) when there's no stored value. With an existing inner item, `onConflict` decides: an error (the default), `update` (merge into it) or `doNothing`, which keeps the inner item and leaves it out of the result. When the path matches more than one array, such as `tournaments.data` when `tournaments` is a list of objects that each have a `data` array, a new item is rejected, since it's unclear which array it belongs to.
  - `create`, `update` and `delete` throw an error when the path points to a value that isn't an array.
  - `delete` removes the matching inner items from every array that the path matches and writes the rest back with their TTL kept (`SET ... KEEPTTL`, or `HSETEX ... KEEPTTL` with `useHashmap`, which needs Redis 8.0+ or Valkey 9.0+). A stored array left without items is deleted.

## Transactions

Transactions use a `transactionId` (Redis `MULTI`) in the options of the entity service methods, and `forceTransaction: true` opens one when no `transactionId` is given. The store manages them: a transaction's commands are queued and only sent when it ends. The entity services of a data module share its store, so a `transactionId` works with every entity service of the module.

To run the operations of several data services in one transaction, a domain service opens it with the `transaction(run)` method of one of its Redis data services and passes the id to each data service call. `transaction` passes the id to `run`, ends the transaction when `run` succeeds and aborts it when `run` throws. Combining the writes of several data services is business logic, so it belongs in the domain service. Data services never inject each other, and they reach the store only through their repository (see [Layers and modules](../Overview/layers.md#encapsulation)). The same works for several writes of one data service. The repository finds an inner item by its inner primary keys, so an update can't change them. The tournament progress domain service of the reference app moves a progress to another tournament in its `update`. It finds the progress first, then deletes it and creates it again with the new tournament, in one transaction:

```typescript
const { items: progressItems } = await dataEntityService.find({ filters, findAll: true });
const movedItems: DataCacheHashmapUserTournamentsProgress[] = [];
for (const progressItem of progressItems) {
  movedItems.push({ ...progressItem, ...updateData });
}
return await dataEntityService.transaction(async (transactionId) => {
  await dataEntityService.delete({ filters, transactionId });
  const createdItems = await dataEntityService.bulkCreate(movedItems, { transactionId });
  const result: DataUpdateResult<DataCacheHashmapUserTournamentsProgress> = { count: createdItems.length };
  if (returnData) {
    result.items = createdItems;
  }
  return { result };
});
```

When the user has already joined the new tournament, the create fails with the `Unique Error`. The transaction is then aborted, so the progress stays in the old tournament.

- When any command of a transaction fails, ending it throws an error that lists the failed `MULTI` blocks.
- A `delete` inside a transaction returns the number of items that exist when it's queued, since the commands only run when the transaction ends.
- The store keeps the values that a transaction has set or deleted until it ends, and `get` with the `transactionId` returns them, so the saves of a transaction see its earlier saves (for example, two creates of inner items in the same stored value). `find` and `count` read only the stored data.
- An aborted transaction is discarded without touching the stored data.

## Cluster and Sentinel

With `clusterMode`, the host and port env variables are comma-separated lists of the cluster's nodes. Redis Cluster runs a `MULTI` block and a multi-key `DEL` only when all of their keys are in the same hash slot, so the module groups the commands of each transaction and each multi-key `DEL` by the hash slots of their keys:

| Mode | Transactions and multi-key `DEL` | Where the keys are |
|---|---|---|
| `clusterMode` without `useHashmap` | One `MULTI` block (and one `DEL`) per hash slot of the keys. The keys of one slot are written atomically; a write of keys in several slots can partly succeed | Spread over the nodes |
| `clusterMode` with `useHashmap` | One `MULTI` block, since the hash is a single key | On the node of the hash's slot |

Scans (`individualSearch: false` and `findAll`) run on every master node in turn, so they find the keys of all nodes.

To write several items of a store without `useHashmap` atomically, give one primary key column of the schema `isHashTag`. The repository wraps that column's value in braces when it builds a key, such as `store-cache-cluster-userCourseProgress-{42}-7`, and Redis Cluster takes the hash slot from the text in the braces alone. All items with the same value then share one slot, so a transaction writes them in one `MULTI` block, while the items with other values still spread over the nodes. The reference app's `userCourseProgress` entity uses the `userId` as its hash tag, and saves all of a user's progress items with one forced transaction.

With `sentinelMode`, the host and port env variables list the Sentinel instances, and `sentinelMasterName` is the name the Sentinels monitor (`mymaster` by default). `sentinelRole: 'slave'` connects to a replica: reads work, and every write fails, since replicas are read-only.
- Typically used through multi-data-service options - e.g. `dataServices: ['cache', 'main']` with `saveAdditionalResultsInFirstService` - see [Multiple data services](../Fundamentals/multiple-data-services.md).

> [!TIP]
> Cached data isn't invalidated by changes made directly in the database (seeds, SQL). Flush Redis/Valkey, or wait for the TTL.

---

Previous: [Relational databases](./rdb.md) · Next: [ClickHouse](./clickhouse.md)
