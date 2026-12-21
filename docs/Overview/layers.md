# Layers and Modules

A NodeC application is split into three layers, and every piece of code belongs to exactly one of them. Each layer is a set of NestJS modules, and each layer only talks to the one below it. This keeps HTTP concerns out of your business logic, and storage concerns out of both.

```mermaid
flowchart TD
  subgraph API["API layer - api-http, api-common, api-rest"]
    MW[Middlewares: CORS, logging, authorization] --> IC[Interceptors: access control, errors] --> CT[Controllers + DTO validation]
  end
  subgraph Domain["Domain layer - core, domain-iam"]
    DS[Domain entity services<br/>multi-data-service orchestration] --- IAM[IAM: auth manager, tokens, users, permissions]
  end
  subgraph Data["Data layer"]
    RDB[data-rdb + data-typeorm<br/>MySQL / PostgreSQL / SQLite]
    CH[data-clickhouse]
    RD[data-redis<br/>Redis / Valkey]
  end
  CT --> DS
  DS --> RDB
  DS --> CH
  DS --> RD
```

| Layer | Contains | Talks to |
|---|---|---|
| **Data** | Entities and their data entity services. Every entity has its own data service for each storage it's saved in | the storage |
| **Domain** | Domain entity services, which hold your business logic. Every entity has its own domain service in each domain module that uses it | data services, other domain services |
| **API** | Controllers, plus the request pipeline (authorization, access control, validation, errors) | domain services only - never the data layer |

## Encapsulation

Every part of the stack encapsulates the part below it, and is the only one that uses it. Inside the data layer, a data service encapsulates its repository, which encapsulates the store (the storage client, such as `RedisStoreService`):

| Part | Encapsulates | Used only by |
|---|---|---|
| Controller | its domain service | the request pipeline |
| Domain service | data services, other domain services | controllers, other domain services |
| Data service | its repository | domain services |
| Repository | the store | its data service |
| Store | the storage connection | repositories |

> [!IMPORTANT]
> This rule holds everywhere in the framework, with no exceptions:
> - A part only calls the public methods of the part right below it. A controller never uses a data service, a domain service never uses a repository or a store, and a data service never uses the store.
> - Data services never inject each other. Logic that combines several data services, including writes that must run in one transaction, is business logic and belongs in a domain service (see [Domain services](./domain-services.md#transactions)).

## Dependency injection

Dependency injection is the third pillar of the framework, next to the layers and the encapsulation. Each class gets every service that it uses through the NestJS DI, in its constructor or in an `@Inject` property, and the callers call those services themselves. This keeps every dependency visible in the constructors, so that the dependency graph has no hidden edges.

The framework's base classes inject the values that the whole app or the whole module shares as properties, with `@Inject(Token) protected name: Type`. These values are the `ConfigProviderService`, the `LoggerService` and the module name (such as `Constants.DOMAIN_MODULE_NAME`). A subclass therefore passes only its own dependencies to `super()`:

```typescript
@Injectable()
export class DomainTasksService extends DomainEntityService<DataDBTask, DataDBTasksService> {
  constructor(dataEntityService: DataDBTasksService) {
    super(dataEntityService);
  }
}
```

Keep these points in mind when you work with the injected properties:
- Nest sets the properties right after it runs the constructor, so a constructor can't read them. Code that needs the config at startup goes into `onModuleInit`, a getter or the method that uses it.
- Nest injects the properties only into the instances that it creates itself. A class that you create with `new` or in a `useFactory` doesn't get them, so provide it with `useClass` instead.
- A subclass keeps its own constructor when it has constructor parameters, because Nest reads their types from the class that it creates.

> [!IMPORTANT]
> These rules hold everywhere in the framework, with no exceptions:
> - A method never receives a service, a provider instance or a set of runtime objects that another class owns, such as connections, as an argument or an option. Passing them hides the dependency and often makes it circular. The only exception is a value that one operation hands to its callback, such as the `transactionManager` that `transaction(run)` passes to `run`.
> - When a class needs the runtime objects of another module, that module provides a service for them under an abstract class token, and the class injects that token.
> - `forwardRef` and circular dependencies are forbidden. When two classes need each other, the design is wrong. Move the shared part down a layer, or let the caller call both classes.
> - A class's signature is never copied into an interface in order to pass the class around or to break a cycle. Use the class itself, or an abstract base class that the implementation extends and that serves as the DI token.

## The arguments of the entity methods

Every entity method of the domain and data layers takes its arguments in the same order:
- `bulkCreate`, `create` and `update` take the data, then the options, then the private options;
- `count`, `delete`, `find` and `findOne` take the options, then the private options.

The options and the private options differ in where they come from:
- The options come from the client. A controller passes them down as it receives them, after it validates them with its DTOs.
- The private options come only from inside the app. Examples are the id of the user, the source of the action and the id of the request. The client can never set them.

A REST route takes the body (or the query), then the request object (`@Req() req`). It builds the private options with the `getPrivateOptions` method of its base class, and passes them to the domain service in the private options position:

```typescript
@Post()
async create(@Body() body: CreateBody<Entity>, @Req() req: RequestWithLocals<unknown>): Promise<DomainCreateResult<Entity>> {
  this.checkMethod(APIEntityMethod.Create);
  const { data, ...options } = body;
  return await this.domainEntityService.create(data, options, this.getPrivateOptions(req));
}
```

> [!IMPORTANT]
> These rules hold everywhere in the framework, with no exceptions:
> - A subclass that overrides an entity method keeps its arguments and their order, and passes the private options on to `super` or to the next layer.
> - The private options are named `privateOptions` and typed with the `*PrivateOptions` type of their method and layer, such as `DomainCreatePrivateOptions`. They aren't renamed or wrapped into another concept.
> - Nothing that the client sends goes into the private options. A value that the client may set belongs in the options.
> - The private options are built inside the methods, with the base classes' `getPrivateOptions` methods, and never with custom decorators.

## The data that the framework's own parts pass on

A value that comes from another part of the app, such as the result of a service, or the data, the options and the private options of a call, already has its type, and the part that made it has already checked it. Neither side of a call processes it again.

The caller passes the arguments on as they are. It doesn't copy, normalize, wrap or default a value that the callee accepts as it is or defaults itself:
- It doesn't unwrap a value whose type is never an array, as `Array.isArray(data) ? data[0] : data` does.
- It doesn't copy the data (`{ ...data }`) for a callee that doesn't change it, and it doesn't deep-clone arguments that nothing changes.
- It doesn't default a value before an object spread, as `...(options || {})` does, because the spread already skips `undefined`.

The receiver uses the value as it arrives. It doesn't check its type again, convert it, rename its fields, map its values onto another enum, unwrap a shape that the value never has or fill in defaults for the fields that the type marks as required. When the callers of a method must cast or unwrap its result, the method is fixed instead. For example, `DataEntityService.processObjectAllowedFields` has overloads, and it returns an array for an array and an object for an object, so its callers need no casts.

When a consumer needs a field that it doesn't get, the part that makes the value adds the field, and the consumer doesn't rebuild it.

> [!IMPORTANT]
> Only the input from outside the app is validated, defaulted and converted: the bodies and the queries of the client requests (with the DTOs), the config and the environment, the raw data of the stores, and the values of third-party libraries. Everything that the framework's own parts pass to each other goes through as it is, in both directions of a call. When a value has the wrong shape, fix the type or the part that makes it, instead of correcting the value before the call or where it arrives.

## One entity through all three layers

From the [First steps](../first-steps.md) app:

```typescript
// Data - a TypeORM entity and its data service
export const DataDBTaskEntitySchema = new EntitySchema<DataDBTask>({
  columns: { ...DBEntitySchema.columns, done: { type: 'boolean', default: false }, title: { type: 'varchar' } },
  name: 'task',
  tableName: 'tasks'
});
export class DataDBTasksService extends TypeORMDBEntityService<DataDBTask> { /* constructor only */ }

// Domain - business logic on top of one or more data services
export class DomainTasksService extends DomainEntityService<DataDBTask, DataDBTasksService> { /* constructor only */ }

// API - REST routes for the domain service
@Controller('tasks')
export class APITasksEntityController extends RESTAPIEntityController<DataDBTask, DomainTasksService> { /* constructor only */ }
```

These three classes give you `POST /tasks`, `POST /tasks/bulk`, `GET /tasks` (with filters, pagination, ordering and relations), `GET /tasks/item/:id`, `PATCH /tasks` and `DELETE /tasks` (soft deletes by default).

## Module types

| Module | Base class | Registers | Example |
|---|---|---|---|
| Data module | `TypeORMDBModule`, `RedisEntityModule`, `ClickHouseDBModule` | the storage connection and every entity module exported from its index file | `apps/first-steps/src/data/db/db.module.ts` |
| Entity module | a plain NestJS module | the repository for one entity, and its data service | `.../entities/tasks/tasks.module.ts` |
| Domain module | a plain, global NestJS module | every service exported from its services index file | `apps/first-steps/src/domain/tasks/tasks.module.ts` |
| API module | `HTTPAPIModule` | every controller exported from its controllers index file, plus the request pipeline | `apps/first-steps/src/api/tasks/tasks.module.ts` |
| App module | a plain NestJS module | the config and logger modules, the data and domain modules, and **one** API module | `apps/first-steps/src/app.module.ts` |

Each app module becomes one NestJS application when you call `NodeCApp.start`. One process can run several, e.g. a public API and an admin API sharing the same domain and data modules (see [Configuration](../Fundamentals/configuration.md)).

## Folder layout

```
src/
  main.ts                   NodeCApp.start(...)
  app.module.ts
  config/                   config.common.ts + profiles/
  data/<dataModule>/        <dataModule>.module.ts, entities/<entity>/, migrations/
  domain/<domainModule>/    <domainModule>.module.ts, services/<entity>/
  api/<apiModule>/          <apiModule>.module.ts, controllers/<entity>/
```

> [!TIP]
> Every `entities/`, `services/` and `controllers/` folder has an index file (`db.entities.ts`, `tasks.services.ts`, `tasks.controllers.ts`) that re-exports everything in it. The modules register whatever that file exports, by **export name suffix** (`...Entity`, `...Module`, `...Service`, `...Controller`) - see [Core utilities](../Fundamentals/core-utilities.md).

> [!WARNING]
> A class that isn't exported from its folder's index file, or whose name doesn't end with the right suffix, is silently ignored - Nest then fails to inject it, or the route doesn't exist.

---

Previous: [First steps](../first-steps.md) · Next: [Controllers](./controllers.md)
