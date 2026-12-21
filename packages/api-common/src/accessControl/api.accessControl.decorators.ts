import { Reflector } from '@nestjs/core';

import { AccessControlContextValue } from './api.accessControl.definitions.js';

export const AccessControlContext =
  Reflector.createDecorator<AccessControlContextValue>();

export const AccessControlResource = Reflector.createDecorator<string>();
