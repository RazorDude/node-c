# API Common

`@node-c/api-common` holds the API code that doesn't depend on a transport. The REST controllers of `@node-c/api-rest` are built on it, and so are the access control interceptor and the authorization middleware of `@node-c/api-http`.

## What the package holds

| Export | What it is |
|---|---|
| `APIEntityBase` | The abstract base class of `RESTAPIEntityController`. It decides which methods are enabled and validates nested options. |
| `APIAccessControlBase` | The abstract base class of `HTTPAccessControlInterceptor`. It finds the access control module name, resource context and resource of a handler. |
| `@AccessControlContext` and `@AccessControlResource` | The decorators that set the resource context of a controller class, and the resource of a handler. The `AccessControlContextValue` type describes the value of `@AccessControlContext`. |
| `APIAuthorizationService` | The service that checks the bearer tokens of a request and finds the user that they belong to. The HTTP API module provides it, and the authorization middleware uses it. |
| `Constants` | The tokens that the API modules use to get the IAM services, `API_MODULE_AUTHORIZATION_SERVICE` and `API_MODULE_AUTHENTICATION_MANAGER_SERVICE`, the name of the session cookie and the pattern of a bearer authorization header. |
| `APIEntityMethod` | The enum of the entity methods: `bulkCreate`, `create`, `delete`, `find`, `findOne` and `update`. |
| `BulkCreateDto`, `CreateDto`, `DeleteDto`, `FindDto`, `FindOneDto`, `UpdateDto`, `UploadFileDto` and their base and options DTOs | The default DTOs of the entity methods. Apps extend them to change the validation of one entity. |
| `DefaultDtos`, `APIEntityDtos`, `BulkCreateBody`, `CreateBody`, `UpdateBody` and the matching options types | The types of the DTO objects and request bodies. |
| `UpdatableValidationPipe` and `@RewriteValidationOptions` | The validation pipe of the entity APIs and the HTTP controllers, and the decorator that changes its options for one DTO class. When `@UsePipes` creates the pipe through the DI, its options are `{ whitelist: true }`. |
| `dtoTransformBoolean`, `dtoTransformNumber` and `dtoTransformRecordToMap` | Transformers for `@Transform(...)`, which turn query string values into real values. |

## The `APIEntityBase` class

`APIEntityBase` holds the logic of the entity APIs. The REST controller extends it and implements `checkMethod`, which throws a 404 when a method isn't enabled.

- `allDefaultMethods` is a static list of the methods that a class can enable. It holds all six methods in `APIEntityBase`, and the REST controllers use it unchanged.
- `getEnabledMethods(dto, defaultMethods)` is a static method that returns the enabled methods. When `defaultMethods` isn't empty, it returns that list. Otherwise it returns the keys of the DTO object that are in `allDefaultMethods`. It is static, because the classes with DTOs call it before they call `super()`.
- `processNestedValidations(data, options)` validates the data with its DTO, and then validates each entry of `optionsOverridesByService` with the options DTO of the method. When the options have a `filtersDto`, it also validates the `filters` of the data with that DTO, in a separate call, so that the `@RewriteValidationOptions` of that DTO apply to the filters. A missing `filters` is validated as an empty object, so a required filter in that DTO makes the filters required. It uses the `validationPipe` property, which the classes with DTOs create in their constructors.
- `getDefaultDtos<Entity>()` returns the default DTO of every method. Subclasses inherit it, so `RESTAPIEntityController.getDefaultDtos<Entity>()` works too.
- The constructor stores the `defaultMethods` that the subclass passes as the enabled methods.

The API layer doesn't set defaults for the options that a client leaves out. A missing option stays `undefined`, so the domain and data services apply their own defaults, such as the `defaultIndividualSearchEnabled` setting of a Redis store.

`DeleteDto` and `UpdateDto` require `filters`. Their base DTOs don't declare `filters`, because `@IsOptional()` on an inherited property would make the filters optional in these DTOs too. The options DTOs of `optionsOverridesByService` declare `filters` as optional. The `filters` of `FindOneDto` are optional, because a REST `findOne` takes the `id` from its path and not from the query. The controller validates the query, and then adds the `id` to the filters. When a client sends `filters`, they must be a non-empty object.

## Access control

`APIAccessControlBase` gets the module reference and the reflector in its constructor, and the logger through the DI. Its `getModuleName()` method returns the value of the `ACCESS_CONTROL_MODULE_NAME` provider of `@node-c/domain-iam`, and falls back to the API module name. Its `getResourceData(context)` method returns the resource context and the resource of the handler that runs. It reads them from `@AccessControlContext` and `@AccessControlResource`, and falls back to the class name and the handler name. It doesn't implement `NestInterceptor`, so `@node-c/api-common` doesn't depend on `rxjs`. The interceptor that extends it implements `intercept`. See [Access control](../Security/access-control.md).

See [Controllers](../Overview/controllers.md#custom-dtos) for custom DTOs.

---

Previous: [HTTP API module](./http-module.md) · Next: [Core utilities](./core-utilities.md)
