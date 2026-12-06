# Multiple Data Services

A domain service can work with several data services for the same entity - for example, a database and a Redis cache in front of it. Instead of writing the "read from the cache, fall back to the database, then cache the result" logic yourself, you describe it with three options on any domain method call:

```typescript
// read from the cache first; if it's not there, read from the database and save it in the cache
const { result } = await coursesService.findOne({
  filters: { id: 5 },
  dataServices: ['cache', 'main'],
  saveAdditionalResultsInFirstService: { serviceName: 'main', useResultsForFirstServiceReturnData: true }
});
```

The domain service can use a list of data services that are passed to its constructor (see [Domain services](../Overview/domain-services.md)): `main` is the first constructor argument, and the others are named in the last `additionalDataServices` constructor argument, e.g. `{ cache: DataCacheCoursesEntityService }`.

## The options

- `dataServices?: string[]` - the services to use, in order. Defaults to `['main']`. The first one is the **first service**, and its result is returned as `result`.
- `optionsOverridesByService?: { [serviceName]: options }` - options for the additional services. Override `filters` are combined with the original filters using `$and`, and the other options replace the original options. Also supports:
  - `runOnNoFirstServiceResultOnly` - **defaults to `true`**: an additional service only runs if the first one returned nothing. Set it to `false` to always run it.
  - `filterByFirstServiceResultFields` - filter the additional service by fields of the first service's result, as `{ sourceField: targetField }` (e.g. `{ id: 'id' }`). It's skipped when the first service returned nothing, so it's normally combined with `runOnNoFirstServiceResultOnly: false`.
  - `returnData` - applies to `create`, `bulkCreate` & `update`, defaults to `false`. Set to `true` if you want to return the created/updated items.
  - `returnOriginalItems` - applies to `create`, `bulkCreate`, `update` & `delete`, defaults to `false`. Set to `true` if you want to return the original items, with their state from before the write opreation on the storage.
- `saveAdditionalResultsInFirstService?: { serviceName, useResultsForFirstServiceReturnData?, saveOptions? }` (find and findOne only) - save what the named additional service found into the first service. With `useResultsForFirstServiceReturnData`, those results are returned as `result` when the first service found nothing.

The response is `{ result, resultsByService? }` - `resultsByService` has each additional service's result, by name.

```mermaid
flowchart TD
  F["First service (dataServices[0])"] --> N[Each additional service, in order]
  N --> O{runOnNoFirstServiceResultOnly<br/>default true}
  O -- "true and the first service found something" --> SK[Skip]
  O -- "false, or nothing found" --> FB{filterByFirstServiceResultFields?}
  FB -- yes, and there is a first result --> FL[Add filters from the first result] --> RUN[Run the service with<br/>options + overrides, filters joined with $and]
  FB -- no --> RUN
  RUN --> SV{saveAdditionalResultsInFirstService<br/>for this service?}
  SV -- yes --> SAVE[Save its results into the first service<br/>optionally return them as result]
  SV -- no --> END["{ result, resultsByService }"]
  SAVE --> END
  SK --> END
```

## How each method uses the additional services

| Method | Additional services get | They run by default when |
|---|---|---|
| `find`, `findOne` | the same options as the first service, plus their overrides | the first service found nothing |
| `create`, `bulkCreate` | the **first service's result** as the data (e.g. with the database-generated id) | never - a successful create is a result, so pass `runOnNoFirstServiceResultOnly: false` |
| `update`, `delete` | the same data and options as the first service | the first service changed something (`count > 0`) |

> [!WARNING]
> `create` with `dataServices: ['main', 'cache']` does **not** write to the cache unless you also pass `optionsOverridesByService: { cache: { runOnNoFirstServiceResultOnly: false } }`.

> [!TIP]
> Additional services get a deep copy of the options, so changes the first service makes to them don't leak into the others.

## Original items that a subclass needs

A domain service subclass can need the deleted items for its own logic, such as cleaning up other data after a delete. It then calls `super.delete` with `returnOriginalItems: true` and passes its result and the caller's options to the protected `omitUnrequestedOriginalItems(deleteResult, requestOptions)` before returning it. The method removes `originalItems` from `result` unless the caller set `returnOriginalItems`, and from each entry of `resultsByService` unless the caller set it at the top level or in that service's `optionsOverridesByService` entry. This keeps the found items, and the relation data that an RDB delete loads for its filters, out of responses that didn't ask for them. The reference app's delegated courses domain service does this when deleting courses through the main service.

`returnOriginalItems` also gives `filterByFirstServiceResultFields` the first service's items, so forcing it makes that option work for the additional services of the delete.

All three options can also come from the REST API's request body or query string (see [Controllers](../Overview/controllers.md)). For a complete example with a Redis cache, see the [Caching recipe](../Recipes/caching.md).

---

Previous: [Logging](./logging.md) · Next: [HTTP API module](./http-module.md)
