import {
  joinFieldNames,
  parseEscapedFieldName
} from '../nestedFieldPath/nestedFieldPath.method.js';
import { SetNestedOptions } from './setNested.definitions.js';

// TODO: implement setNestedArraysPerIndex
/**
 * Sets a value in a deeply nested object, for example foo.bar.0.baz in {foo: {bar: [{baz: 'test'}]}}.
 * @param parent (required) - The object to set the value in.
 * @param field (required) - The path to the field.
 * @param value (required) - The value to set.
 * @returns boolean true if successful, false if not found
 */
export function setNested(
  parent: unknown,
  field: string,
  value: unknown,
  options?: SetNestedOptions
): boolean {
  if (field === '') {
    return false;
  }
  const { removeNestedFieldEscapeSign } = options || {};
  const fieldNames = field.split('.');
  let currentParent = parent;
  let finalResult = false;
  const loopEnd = fieldNames.length - 1;
  for (let i = 0; i <= loopEnd; i++) {
    if (currentParent === null) {
      return false;
    }
    // TODO: setNested for specific indexes
    // if the current parent is an array and the next field path item is not an index - set the value in all of the array's sub-items
    if (
      Array.isArray(currentParent) &&
      Number.isNaN(Number.parseInt(fieldNames[i], 10))
    ) {
      let atLeastOnItemSet = false;
      const nestedFieldPath = joinFieldNames(fieldNames, i, loopEnd);
      currentParent.forEach((item) => {
        if (typeof item !== 'object' || item === null) {
          return;
        }
        const result = setNested(item, nestedFieldPath, value);
        if (result && !atLeastOnItemSet) {
          atLeastOnItemSet = true;
        }
      });
      return atLeastOnItemSet;
    }
    const { endIndex, fieldName } = parseEscapedFieldName(
      fieldNames,
      i,
      removeNestedFieldEscapeSign
    );
    i = endIndex;
    if (i === loopEnd) {
      (currentParent as Record<string, unknown>)[fieldName] = value;
      finalResult = true;
      break;
    }
    if (
      typeof (currentParent as Record<string, unknown>)[fieldName] ===
      'undefined'
    ) {
      (currentParent as Record<string, unknown>)[fieldName] = {};
    }
    currentParent = (currentParent as Record<string, unknown>)[fieldName];
  }
  return finalResult;
}
