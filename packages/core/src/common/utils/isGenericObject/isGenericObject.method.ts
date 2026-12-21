import { GenericObject } from '../../definitions/common.definitions.js';

export function isGenericObject(value: unknown): value is GenericObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
