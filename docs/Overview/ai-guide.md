# AI Guide - Overview

Checklists for adding or changing controllers, domain services and API modules. See the [main AI guide](../ai-guide.md) for the repo map and conventions, and [Controllers](./controllers.md), [Domain services](./domain-services.md) and [HTTP API module](../Fundamentals/http-module.md) for the details.

## Key files

| Concern | File |
|---|---|
| Module setup, middleware order and global filter | `packages/api-http/src/module/http.api.module.ts` |
| Middlewares | `packages/api-http/src/middlewares/` |
| REST controller, default routes | `packages/api-rest/src/entityController/rest.entity.controller.ts` |
| Route enabling, nested validation, default DTOs | `packages/api-common/src/entity/` |
| Access control decorators and the resource lookup | `packages/api-common/src/accessControl/` |
| Domain entity service base class | `packages/core/src/domain/entityService/domain.entity.service.ts` |
| Smallest complete example (all three layers) | `apps/first-steps/src/` |
| API module with IAM (reference app) | `apps/test/src/api/coursePlatformDelegated/coursePlatformDelegated.module.ts` |

## Adding a controller

1. Extend `RESTAPIEntityController<Entity, DomainService>` and call `super(domainService, dtos, reflector, defaultRouteMethods?)`.
2. Use `RESTAPIEntityController.getDefaultDtos<Entity>()`, or your own DTOs extending the `@node-c/api-common` ones. A DTO only defines its properties, with their validation and transformation decorators, and has no methods, not even static ones. It never converts the filter values of the entity routes (`count`, `delete`, `find`, `findOne` and `update`), such as date texts, because the data layer converts them by the column types of its schema. In a DTO, only the transformers of `@node-c/api-common`, such as `dtoTransformBoolean` and `dtoTransformNumber`, convert values: the request's own options, and the input of a custom route whose data method runs its own query, so that the DTO can validate it.
3. Restrict the routes with `defaultRouteMethods` - but remember that a route in that list is enabled even without a DTO, and then isn't validated.
4. Set `@AccessControlContext('...')` from `@node-c/api-common` - it's the `resourceContext` permissions must use. Otherwise it's the class name.
5. Export the controller from the API module's controllers index file.
6. Add permissions for every enabled handler (`find`, `findOne`, ...) - non-admin users get a 403 without them.

## Adding a custom route

- Custom handlers go through the same middleware and interceptors. The handler method name is the access control resource, unless you set `@AccessControlResource('...')`.
- Type the `@Body()`/`@Query()` parameters with DTO classes. `RESTAPIEntityController` applies `UpdatableValidationPipe` with `@UsePipes`, and the pipe validates them and strips unknown properties. A controller that doesn't extend it adds `@UsePipes(UpdatableValidationPipe)` itself. Untyped or interface-typed parameters aren't validated.
- Throw `ApplicationError` (400, or `data.statusCode`), or `HttpException` with an **object** response (`{ message, statusCode }`). A string response becomes a 500.
- A public route (no login) must be in the module config's `anonymousAccessRoutes`.
- Take the request after the body or the query (`@Req() req: RequestWithLocals<unknown>`), and pass `this.getPrivateOptions(req)` to the domain service in the private options position. Don't write a custom decorator for it.

## Adding a domain service

1. Extend `DomainEntityService<Entity, MainDataService, Data?, AdditionalServices?>` and call `super(mainDataService, undefined, { cache, ... })` - the second argument is the enabled methods. The base class injects the logger itself.
2. Export it from the domain module's services index file (name ending with `Service`).
3. For additional data services, remember `runOnNoFirstServiceResultOnly` defaults to `true` - creates don't reach them without an override.
4. Put the business logic here: logic that combines several data services, and writes that must run in one transaction. Open the transaction with `dataEntityService.transaction(run)` and pass what `run` receives (the `transactionManager` for RDB, the `transactionId` for Redis) to every data service call inside `run`.
5. Use only the data services' public methods - never a repository or a store - and don't move the logic into a data service that injects another data service (see [Layers and modules](./layers.md#encapsulation)).
6. Inject every service that the domain service uses. Never take a service as a method argument or option, and never use `forwardRef` (see [Layers and modules](./layers.md#dependency-injection)).
7. Keep the argument order of the entity methods in every override: `bulkCreate`, `create` and `update` take `(data, options, privateOptions)`, and `count`, `delete`, `find` and `findOne` take `(options, privateOptions)`. Pass `privateOptions` on to `super`. The private options carry the `userId`, `source` and `requestId` of the request, and the client never sets them (see [Layers and modules](./layers.md#the-arguments-of-the-entity-methods)).
8. When an override forces options that the caller didn't send, don't return what they add. For a forced `returnOriginalItems` on `delete`, return `this.omitUnrequestedOriginalItems(deleteResult, options)`.
9. Pass the data and the options on to the data services as they are, without copying, normalizing or defaulting them, and use the results of the data services and the private options as they arrive. Don't check their types again, convert them, remap their values or fill in defaults, because only the input from outside the app needs that (see [Layers and modules](./layers.md#the-data-that-the-framework-s-own-parts-pass-on)).

## Adding an API module

1. Extend `HTTPAPIModule` with static `moduleOptions` (`folderData`, `moduleClass`, `moduleName`, `providers`).
2. For protected routes, provide `ACCESS_CONTROL_MODULE_NAME` and the authorization, authentication manager and token manager services. An API with only `anonymousAccessRoutes` needs none of them (see `apps/first-steps`).
3. Add `config.api.<moduleName>` (`hostname`, `port`, `allowedOrigins`, `anonymousAccessRoutes`, ...).
4. Import `APIXModule.register(APIXModule.moduleOptions)` in its own app module and add it to `NodeCApp.start`'s `apiModulesOptions`.

## Checking a change

- Test with the e2e suite. Calls with a non-admin user show permission problems that admin calls hide.
- For query string requests, remember that `qs` parses only 5 levels deep.
- Unknown routes return the middleware's empty 401 when there's no valid token - don't read it as an auth bug.
- Renewed tokens come back in the response's `Authorization` header.
