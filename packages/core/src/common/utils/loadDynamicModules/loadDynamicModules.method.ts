import { ClassProvider, DynamicModule, Provider } from '@nestjs/common';

import { GenericObject } from '../../definitions/common.definitions.js';

import {
  ProviderWithInjectionToken,
  RegistrableModule
} from './loadDynamicModules.definitions.js';

const regExps = {
  base: new RegExp(/^base(.+)?$/),
  controllers: new RegExp(/[cC]ontroller$/),
  deprecatedEntities: new RegExp(/[eE]ntity$/),
  entities: new RegExp(/[eE]ntitySchema$/),
  modules: new RegExp(/[mM]odule$/),
  services: new RegExp(/[sS]ervice$/)
};

function getModule(
  moduleClass: RegistrableModule,
  registerOptions: unknown
): DynamicModule {
  return moduleClass.register
    ? moduleClass.register(registerOptions)
    : moduleClass;
}

function getNonEmptyItems<Item>(items: Item[]): Item[] | undefined {
  return items.length > 0 ? items : undefined;
}

function getProviders(item: ProviderWithInjectionToken): Provider[] {
  if (!item.injectionToken) {
    return [item];
  }
  return [
    {
      provide: item.injectionToken,
      useClass: item as ClassProvider['useClass']
    },
    item
  ];
}

export const loadDynamicModules = (
  folderData: GenericObject<unknown>,
  options?: {
    moduleRegisterOptions?: unknown;
    registerOptionsPerModule?: GenericObject;
  }
): {
  controllers?: Provider[];
  entities?: unknown[];
  modules?: DynamicModule[];
  services?: Provider[];
} => {
  const { moduleRegisterOptions, registerOptionsPerModule } = options || {};
  const controllers: Provider[] = [];
  const entities: unknown[] = [];
  const modules: DynamicModule[] = [];
  const services: Provider[] = [];
  for (const key in folderData) {
    const actualKey = key as keyof typeof folderData;
    if (key.match(regExps.base)) {
      continue;
    }
    if (key.match(regExps.controllers)) {
      controllers.push(
        ...getProviders(folderData[actualKey] as ProviderWithInjectionToken)
      );
      continue;
    }
    if (key.match(regExps.entities)) {
      entities.push(folderData[actualKey]);
      continue;
    }
    if (key.match(regExps.deprecatedEntities)) {
      // oxlint-disable-next-line eslint/no-console -- It also runs in the generated datasource files, which have no Nest logger.
      console.warn(
        `[loadDynamicModules]: The export name "${key}" ends with "Entity", which is deprecated. Rename the export so that its name ends with "EntitySchema".`
      );
      entities.push(folderData[actualKey]);
      continue;
    }
    if (key.match(regExps.modules)) {
      modules.push(
        getModule(
          folderData[actualKey] as RegistrableModule,
          registerOptionsPerModule?.[key] || moduleRegisterOptions
        )
      );
      continue;
    }
    if (key.match(regExps.services)) {
      services.push(
        ...getProviders(folderData[actualKey] as ProviderWithInjectionToken)
      );
    }
  }
  return {
    controllers: getNonEmptyItems(controllers),
    entities: getNonEmptyItems(entities),
    modules: getNonEmptyItems(modules),
    services: getNonEmptyItems(services)
  };
};
