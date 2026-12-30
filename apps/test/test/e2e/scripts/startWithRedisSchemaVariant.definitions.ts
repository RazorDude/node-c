export enum RedisSchemaVariant {
  AllValidationTypes = 'allValidationTypes',
  ArrayRootValue = 'arrayRootValue',
  ConditionalValidationWithoutCondition = 'conditionalValidationWithoutCondition',
  DateColumns = 'dateColumns',
  DoNothingOnConflict = 'doNothingOnConflict',
  HashTagOnNonPrimaryColumn = 'hashTagOnNonPrimaryColumn',
  InvalidOnConflict = 'invalidOnConflict',
  InvalidTTL = 'invalidTTL',
  InvalidValidationType = 'invalidValidationType',
  IsArrayWithoutInnerPrimary = 'isArrayWithoutInnerPrimary',
  PrimaryWithoutOrder = 'primaryWithoutOrder',
  TwoHashTagColumns = 'twoHashTagColumns',
  UnrecognizedGeneratedPrimaryKeyType = 'unrecognizedGeneratedPrimaryKeyType'
}

export type RedisSchemaVariantCheck =
  | RedisSchemaVariant.ArrayRootValue
  | RedisSchemaVariant.DateColumns
  | RedisSchemaVariant.DoNothingOnConflict
  | RedisSchemaVariant.InvalidOnConflict
  | RedisSchemaVariant.InvalidTTL
  | RedisSchemaVariant.UnrecognizedGeneratedPrimaryKeyType;

export interface RedisSchemaVariantItem {
  createdAt?: Date | string;
  id: number;
  name?: string;
  updatedAt?: Date | string;
}
