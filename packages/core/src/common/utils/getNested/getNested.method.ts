// oxlint-disable no-use-before-define
import { GenericObject } from '../../definitions/common.definitions.js';
import {
  joinFieldNames,
  parseEscapedFieldName
} from '../nestedFieldPath/nestedFieldPath.method.js';
import { GetNestedOptions } from './getNested.definitions.js';

/**
 * Extracts a value from a deeply nested object, for example foo.bar.0.baz from {foo: {bar: [{baz: 'test'}]}}.
 * @param parent (required) - The object to retrieve the value from.
 * @param field (required) - The path to the field.
 * @param options (optional) - Method executiom options, such as arrayItemsShouldBeUnique.
 * @returns The decoded object or value.
 */
export function getNested<ReturnData = unknown>(
  parent: unknown,
  field: string,
  options?: GetNestedOptions
): {
  paths: string[];
  unifiedValue?: ReturnData | ReturnData[];
  values: (ReturnData | undefined)[];
} {
  if (typeof parent !== 'object' || parent === null || field.length === 0) {
    return { paths: [field], values: [] };
  }
  const { arrayItemsShouldBeUnique, removeNestedFieldEscapeSign } =
    options || {};
  const fieldData = field.split('.');
  const fieldDataLength = fieldData.length;
  const paths: string[] = [];
  const values: (ReturnData | undefined)[] = [];
  let currentElement = parent;
  let currentPath = '';
  for (let i = 0; i < fieldDataLength; i++) {
    // the paths keep the escape signs, so that setNested treats an escaped element as a single key as well
    const {
      endIndex,
      fieldName: innerElementName,
      pathFieldName
    } = parseEscapedFieldName(fieldData, i, removeNestedFieldEscapeSign);
    i = endIndex;
    const nextElement = (currentElement as GenericObject)[innerElementName];
    currentPath += `${currentPath.length > 0 ? '.' : ''}${pathFieldName}`;
    if (typeof nextElement === 'undefined') {
      paths.push(currentPath);
      break;
    }
    if (nextElement === null && i < fieldDataLength - 1) {
      paths.push(field);
      break;
    }
    // if the next element is an array, prepare to return an array of the inner items
    if (Array.isArray(nextElement)) {
      // if this is the last item, just return the array
      if (i === fieldDataLength - 1) {
        paths.push(currentPath);
        values.push(nextElement as ReturnData);
        break;
      }
      // if the next item is not an index, recursively call self for each item of the array
      if (Number.isNaN(Number.parseInt(fieldData[i + 1], 10))) {
        const innerPath = joinFieldNames(fieldData, i + 1, fieldDataLength - 1);
        // oxlint-disable-next-line eslint/no-loop-func -- False psoitive.
        nextElement.forEach((item, itemIndex) => {
          const { paths: innerPaths, values: innerValue } =
            getNested<ReturnData>(item, innerPath, options);
          // flatten inner arrays - the item index locates the item, and the inner path locates the value inside it
          innerValue.forEach((innerValueItem, innerValueItemIndex) => {
            if (
              !arrayItemsShouldBeUnique ||
              values.indexOf(innerValueItem) === -1
            ) {
              paths.push(
                `${currentPath}.${itemIndex}.${innerPaths[innerValueItemIndex]}`
              );
              values.push(innerValueItem);
            }
          });
        });
        break;
      }
    }
    currentElement = nextElement as GenericObject;
    if (i === fieldDataLength - 1) {
      paths.push(currentPath);
      values.push(currentElement as ReturnData);
    }
  }
  return {
    paths,
    unifiedValue: getUnifiedValue(paths, values) as ReturnData | ReturnData[],
    values
  };
}

function getUnifiedValue<ReturnData>(
  paths: string[],
  values: (ReturnData | undefined)[]
): (ReturnData | undefined)[] | ReturnData | undefined {
  if (paths.length > 1 || values.length > 1) {
    return values;
  }
  return values[0];
}
