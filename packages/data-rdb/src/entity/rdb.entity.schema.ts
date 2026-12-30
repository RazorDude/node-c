export type RDBEntityRelationType =
  | 'one-to-one'
  | 'one-to-many'
  | 'many-to-one'
  | 'many-to-many';

export interface RDBEntitySchema {
  options: {
    columns: {
      [columnName: string]:
        | {
            deleteDate?: boolean;
            name?: string;
            primary?: boolean;
            select?: boolean;
            type?: unknown;
          }
        | undefined;
    };
    name: string;
    relations?: {
      [relationName: string]:
        | {
            target: unknown;
            type: RDBEntityRelationType;
          }
        | undefined;
    };
  };
}
