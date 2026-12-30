import { ParsedEscapedFieldName } from './nestedFieldPath.definitions.js';

const regExps = {
  leadingDollar: new RegExp(/^\$/),
  trailingDollar: new RegExp(/\$$/)
};

/**
 * Joins a range of field path elements with dots.
 * @param fieldNames (required) - The field path, split by dots.
 * @param startIndex (required) - The index of the first element to join.
 * @param endIndex (required) - The index of the last element to join.
 * @returns The joined field path.
 */
export function joinFieldNames(
  fieldNames: string[],
  startIndex: number,
  endIndex: number
): string {
  let fieldPath = fieldNames[startIndex];
  for (let i = startIndex + 1; i <= endIndex; i++) {
    fieldPath += `.${fieldNames[i]}`;
  }
  return fieldPath;
}

/**
 * Handles Sequelize-style $foo.bar$ field path elements, which should be treated as a single element.
 * @param fieldNames (required) - The field path, split by dots.
 * @param startIndex (required) - The index of the current field path element.
 * @param removeEscapeSign (optional) - Whether to remove the $ signs from the returned field name. Defaults to true.
 * @returns The index of the last element of the escaped field name, the field name and the field name with the escape signs kept.
 */
export function parseEscapedFieldName(
  fieldNames: string[],
  startIndex: number,
  removeEscapeSign = true
): ParsedEscapedFieldName {
  const startFieldName = fieldNames[startIndex];
  const notEscaped = {
    endIndex: startIndex,
    fieldName: startFieldName,
    pathFieldName: startFieldName
  };
  if (startFieldName.charAt(0) !== '$') {
    return notEscaped;
  }
  const fieldNamesCount = fieldNames.length;
  let closingBracketIndex = startIndex + 1;
  while (closingBracketIndex < fieldNamesCount) {
    const element = fieldNames[closingBracketIndex];
    // another $ opens before the current one closed, so the current one is just a variable name, not a bracket
    if (element.charAt(0) === '$') {
      return notEscaped;
    }
    if (element.charAt(element.length - 1) === '$') {
      const pathFieldName = joinFieldNames(
        fieldNames,
        startIndex,
        closingBracketIndex
      );
      return {
        endIndex: closingBracketIndex,
        fieldName: removeEscapeSign
          ? pathFieldName
              .replace(regExps.leadingDollar, '')
              .replace(regExps.trailingDollar, '')
          : pathFieldName,
        pathFieldName
      };
    }
    closingBracketIndex++;
  }
  return notEscaped;
}
