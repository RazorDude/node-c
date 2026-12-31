import { Request } from 'express';

export interface RequestWithLocals<User, Query = Request['query']> extends Omit<
  Request,
  'query'
> {
  locals?: {
    isAnonymous?: boolean;
    isApiKeyRoute?: boolean;
    user?: User;
    userId?: number | string;
    [fieldName: string]: unknown;
  };
  query: Query;
  rawBody?: string;
}
