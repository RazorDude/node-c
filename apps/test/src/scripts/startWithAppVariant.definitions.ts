import { type DynamicModule } from '@nestjs/common';

import { type NodeCAppStartOptions } from '@node-c/core';

export interface StartWithAppVariantItem {
  appModule: DynamicModule;
  selfRequestHeaders?: Record<string, string>;
  startOptions?: NodeCAppStartOptions;
}
