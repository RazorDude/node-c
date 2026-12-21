import { HttpMethod } from '../../definitions/common.constants.js';
import { GenericObject } from '../../definitions/common.definitions.js';

export interface HTTPRequestData {
  apiKey?: string;
  apiSecret?: string;
  apiSecretHashingAlgorithm?: string;
  body?: GenericObject<unknown>;
  headers?: GenericObject<string>;
  isFormData?: boolean;
  isJSON?: boolean;
  method?: HttpMethod;
  query?: GenericObject<unknown>;
  requestInit?: RequestInit;
  returnFullResponse?: boolean;
  throwOnError?: boolean;
}

export interface HTTPRequestResponseData<Data = unknown> {
  data?: Data;
  fullResponse?: {
    body: Data;
    headers: GenericObject<string>;
    status: number;
  };
  hasError: boolean;
  statusCode: number;
}
