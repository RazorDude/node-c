# AI Guide - Fundamentals

Checklists for working on configuration, startup, logging, multi-data-service calls and the request pipeline. See the [main AI guide](../ai-guide.md) for the repo map and conventions, and the [Security AI guide](../Security/ai-guide.md) for authentication and permissions.

## Key files

| Concern | File |
|---|---|
| Config loading, env mapping | `packages/core/src/common/configProvider/configProvider.service.ts` (+ `.definitions.ts` for every option, and `.constants.ts` for the default env keys and the TypeORM driver types) |
| App startup | `packages/core/src/app.ts` |
| Datasource file generation script (needs `AppModuleBase` in `dist/app.module.js`) | `packages/core/src/scripts/generateDatasourceFiles.ts` |
| Logger and default pino params | `packages/core/src/common/logger/logger.service.ts` |
| Multi-data-service logic | `packages/core/src/domain/entityService/domain.entity.service.ts` |
| `getNested` / `setNested` / `loadDynamicModules` | `packages/core/src/common/utils/` |
| API module, middleware order and global filter | `packages/api-http/src/module/http.api.module.ts` |
| Error responses | `packages/api-http/src/interceptors/http.interceptors.error.ts`, `packages/api-http/src/filters/http.filters.exception.ts` |
| Access control decorators, resource lookup, IAM service tokens | `packages/api-common/src/accessControl/`, `packages/api-common/src/common/definitions/common.constants.ts` |
| Bearer token authorization shared by the API modules | `packages/api-common/src/authorization/api.authorization.service.ts` |
| Minimal app (no IAM) | `apps/first-steps/src/` |
| App modules and env key maps (reference app) | `apps/test/src/app.module.ts` |
| Config (reference app) | `apps/test/src/config/config.common.ts`, `apps/test/src/config/profiles/` |

## Debugging a failed request

| Response | Where it comes from | What to check |
|---|---|---|
| 401, empty body | Authorization middleware | Token missing, invalid or expired; route not in `anonymousAccessRoutes`; the route doesn't exist; no authorization service provided |
| 403, empty body | Authorization middleware (API keys) | Wrong key or signature; route not in `allowedApiKeyRoutes` |
| 403 `{ error: 'Forbidden', statusCode: 403 }` | Access control interceptor (formatted by the exception filter) | The `No user access to resource ... - <errorCode>` log line - then the permissions, in id order |
| 400 `{ error: 'Authentication failed.' }` | Authentication manager | The `[Domain.<module>.AuthenticationManager]` log lines |
| 400/500 `{ error, statusCode }` | Error interceptor | The error message - DTO validation, data layer or domain errors |
| 404 `{ error: 'Not found' }` | REST controller | The route isn't enabled (DTOs / `defaultRouteMethods`) |

## Before adding a module or a config option

1. Add the module's section to `config.common.ts` (and the profiles, for per-environment values).
2. If it reads anything from the environment, add its name to `envKeysParentNames` and its fields to `envKeys` in the app module, and declare `<CATEGORY>_<MODULE>_MODULE_TYPE` in the env files.
3. Parse numbers and booleans that come from the environment - they're strings.
4. Import the module in every app module that needs it.
5. Keep the `ConfigProviderModule` options in `AppModuleBase.configProviderModuleRegisterOptions` in `src/app.module.ts` - the datasource script reads them from there.

## Things that are easy to get wrong

- `runOnNoFirstServiceResultOnly` defaults to `true` - additional data services don't run when the first one found (or created) something, and update/delete only run them when the first one changed something.
- `getNested` returns `undefined` for a path through an empty array, and a plain value (not an array) for a single match.
- `LoggerModule.register({ pinoParams })` replaces the default params - spread `DEFAULT_PINO_PARAMS` to keep them, and set `mkdir: true` on file targets.
- A nested `transaction` call on a data service of the same data module joins the outer transaction, because the RDB and Redis data services keep their open transaction in an `AsyncLocalStorage` scope.
- The IAM module's `checkAccessTokenExistenceLocally` makes every check look for the exact access token, and for the refresh token of a renewal, in the user's stored tokens in `cacheAuth`. A token that was revoked or replaced on any instance fails on its next request. `purgeOldFromData` in the IAM module's config, which is `true` when it isn't set, makes a login or a renewal delete the user's other stored tokens. With `purgeOldFromData: false`, a renewal deletes only the access, refresh and id tokens that it replaces, and a new id token deletes the user's other id tokens only when its content differs from the last stored one.
- The IAM service tokens (`API_MODULE_AUTHORIZATION_SERVICE`, `API_MODULE_AUTHENTICATION_MANAGER_SERVICE`) and `@AccessControlContext`/`@AccessControlResource` come from `@node-c/api-common`, not from `@node-c/api-http`.
- `@node-c/core` and `@node-c/data-typeorm` declare their CLI bins as `node ./dist/...` strings, which npm doesn't link - call the scripts by path (`node node_modules/@node-c/core/dist/scripts/generateDatasourceFiles.js`) and use TypeORM's own `typeorm` CLI.
