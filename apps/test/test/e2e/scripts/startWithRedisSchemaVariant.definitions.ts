export enum RedisSchemaVariant {
  DateColumns = 'dateColumns',
  DoNothingOnConflict = 'doNothingOnConflict',
  IsArrayWithoutInnerPrimary = 'isArrayWithoutInnerPrimary'
}

export interface RedisSchemaVariantItem {
  createdAt?: Date | string;
  id: number;
  name?: string;
  updatedAt?: Date | string;
}
