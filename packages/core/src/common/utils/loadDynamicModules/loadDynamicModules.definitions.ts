import { DynamicModule, Provider } from '@nestjs/common';

export type ProviderWithInjectionToken = Provider & {
  injectionToken?: string;
};

export type RegistrableModule = DynamicModule & {
  register?: (..._args: unknown[]) => DynamicModule;
};
