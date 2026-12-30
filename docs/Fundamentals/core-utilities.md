# Core Utilities

`@node-c/core` exports a few utilities that the rest of the framework is built on. Permissions, output rules, config loading and module registration all depend on them.

## `getNested(parent, path, options?)`

Reads a value at a deeply nested, dot-separated path, going through both objects and arrays.

```typescript
getNested({ user: { assignedCourses: [{ id: 1 }, { id: 4 }] } }, 'user.assignedCourses.id');
// { paths: ['user.assignedCourses.0.id', 'user.assignedCourses.1.id'], values: [1, 4], unifiedValue: [1, 4] }

getNested({ query: { filters: { id: '3' } } }, 'query.filters.id');
// { paths: ['query.filters.id'], values: ['3'], unifiedValue: '3' }

getNested({ user: { assignedCourses: [] } }, 'user.assignedCourses.id');
// { paths: [], values: [], unifiedValue: undefined }
```

- **`unifiedValue`** is what most callers use: the single value when exactly one was found, an array when there were several values, and `undefined` when nothing was found.
  - When the path continues past an array, it's applied to every item, and the results are flattened. If you want to read a specific array item instead ot the whole array, a numeric segment (`items.0.id`) must be passed.
  - When the path *ends* on an array, the array itself is the value.
- `paths` gives the concrete path of each value, with array indexes filled in.
- `values` containes the non-flattened values found at each `path`.
- **Escaping dots** - a segment wrapped in `$...$` is one key: `filters.$courseType.name$` reads the key `courseType.name` inside `filters`. The `$` signs are removed from the key before reading it, unless `removeNestedFieldEscapeSign: false` is passed.
- `arrayItemsShouldBeUnique: true` drops duplicate values.

## `setNested(parent, path, value, options?)`

Writes a value at a dot-separated path and returns whether anything was set.

- Missing intermediate objects are created.
- When the path continues past an array (without an index), the value is set **in every item** - this is how, in the access control systen, output rules like `result.items.deletedAt` apply to every found item.
- Supports the same `$...$` escaping and `removeNestedFieldEscapeSign` option as `getNested`. The options also apply to the items of an array that the path continues past.
- `setNestedArraysPerIndex` is accepted but not implemented yet.

## `loadDynamicModules(folderData, options?)`

Turns the exports of an index file (`import * as FolderData from './entities/db.entities.js'`) into NestJS building blocks, **by export name**:

| Export name ends with | Goes into | Used by |
|---|---|---|
| `Controller` | `controllers` | HTTP API modules |
| `EntitySchema` (or the deprecated `Entity`, which logs a warning) | `entities` | TypeORM data modules, generated datasource files |
| `Module` | `modules` - `register(options)` is called if the class has it | data modules (entity modules) |
| `Service` | `services` | domain modules, HTTP API modules |

- Names starting with `base` are skipped.
- Anything else (interfaces, constants, schemas like `DataCacheCourseEntitySchema`) is ignored.
- A controller or service with a static `injectionToken` is also registered under that token, and the token gives the same instance as the class itself. The token can be any NestJS injection token. An abstract base class that the service extends works best, because the classes of other modules can then inject the service by its type, without `@Inject`. Keep the abstract class out of the index file, or name it so that it doesn't end with `Service`, because the loader would otherwise try to register it.
- `options.moduleRegisterOptions` / `options.registerOptionsPerModule[exportName]` are passed to the modules' `register`.

## `httpRequest(url, data)`

A wrapper of the global `fetch` of Node.js, used for calls to other services (OAuth2 providers, other NodeC apps):
- `method` (default GET), `query` (GET) or `body` (other methods), `headers`, `isJSON`, `isFormData`, and `requestInit` for extra `fetch` options.
- The query and an `isFormData` body are serialized with `qs`. Any other body is sent as JSON. `fetch` doesn't add a `Content-Type: application/json` header by itself, so set `isJSON` to send it.
- `apiKey` (+ `apiSecret` and `apiSecretHashingAlgorithm`) - sends `Authorization: ApiKey <key> <HMAC signature>`, the format the authorization middleware expects
- returns `{ data, hasError, statusCode }`, or the full response with `returnFullResponse`. The body is parsed as JSON when the response's `Content-Type` says JSON, and is returned as text otherwise. A 4xx or 5xx response sets `hasError`, and `throwOnError` turns it into an `ApplicationError`.

## Other exports

- `ApplicationError` - the error class to throw from domain and data code. `new ApplicationError(message, { statusCode })` sets the HTTP status (`errorCode` takes precedence over `statusCode`; 400 if neither is set).
- `base64UrlEncode(buffer | string)` - URL-safe base64 without padding (used for PKCE).
- `ConfigProviderService`, `NodeCApp` - see [Configuration](./configuration.md). `LoggerService` - see [Logging](./logging.md).
- `DomainEntityService`, `DataEntityService` - see [Domain services](../Overview/domain-services.md).

---

Previous: [API common](./api-common.md) · Next: [Defining entities](../Data/entities.md)
