# Fundamentals

The building blocks every NodeC app uses, beyond the three layers.

- [Configuration and startup](./configuration.md) - config files, profiles, environment variables and `NodeCApp.start`
- [Logging](./logging.md) - the logger, and what the framework logs
- [Multiple data services](./multiple-data-services.md) - cache-first reads and writing to several storages
- [HTTP API module](./http-module.md) - the request pipeline: middlewares, validation and error handling
- [API common](./api-common.md) - the entity DTOs, the validation pipe, the access control base class and the token authorization service that the API packages share
- [Core utilities](./core-utilities.md) - `getNested`, `setNested`, `loadDynamicModules` and `httpRequest`
