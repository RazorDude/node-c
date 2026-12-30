import { DynamicModule, InjectionToken, Provider } from '@nestjs/common';

export type ProviderWithInjectionToken = Provider & {
  injectionToken?: InjectionToken;
};

export type RegistrableModule = DynamicModule & {
  register?: (..._args: unknown[]) => DynamicModule;
};
