import crypto from 'node:crypto';
import { HttpStatus } from '@nestjs/common';

import axios, { type AxiosResponse, type RawAxiosHeaders } from 'axios';

import { HttpMethod } from '../../definitions/common.constants.js';
import { GenericObject } from '../../definitions/common.definitions.js';
import { ApplicationError } from '../../definitions/common.errors.js';
import { GetRequestSignatureContentData } from '../getRequestSignatureContent/getRequestSignatureContent.definitions.js';
import { getRequestSignatureContent } from '../getRequestSignatureContent/getRequestSignatureContent.method.js';
import {
  HTTPRequestData,
  HTTPRequestResponseData
} from './httpRequest.definitions.js';

function buildResponseData<ResponseData>(
  response: AxiosResponse,
  data: HTTPRequestData
): HTTPRequestResponseData<ResponseData> {
  const { status } = response;
  const hasError = status >= HttpStatus.BAD_REQUEST;
  const usefulResponse = {
    body: response.data,
    headers: response.headers as RawAxiosHeaders,
    status
  };
  if (hasError && data.throwOnError) {
    throw new ApplicationError(
      `An httpRequest error with statusCode ${status} has occurred.`,
      usefulResponse
    );
  }
  const returnData: HTTPRequestResponseData<ResponseData> = {
    hasError,
    statusCode: status
  };
  if (data.returnFullResponse) {
    returnData.fullResponse = usefulResponse;
  } else if (response.data) {
    returnData.data = response.data;
  }
  return returnData;
}

function getApiKeyAuthorizationHeader(data: {
  apiKey: string;
  apiSecret?: string;
  apiSecretHashingAlgorithm?: string;
  body?: GetRequestSignatureContentData['body'];
  method: HttpMethod;
  query?: object;
  url: string;
}): string {
  const { apiKey, apiSecret, apiSecretHashingAlgorithm, body, method, query } =
    data;
  const authorization = `ApiKey ${apiKey}`;
  // encoding of the request payload via an apiSecret and an asymmetric cryptographic algorithm
  if (!apiSecret || !apiSecretHashingAlgorithm) {
    return authorization;
  }
  const signatureContent = getRequestSignatureContent({
    body,
    fallback: data.url,
    method,
    query
  });
  return `${authorization} ${crypto.createHmac(apiSecretHashingAlgorithm, apiSecret).update(signatureContent).digest('hex')}`;
}

function getContentTypeHeader(data: HTTPRequestData): GenericObject<string> {
  if (data.isJSON) {
    return { 'Content-Type': 'application/json' };
  }
  if (data.isFormData) {
    return { 'Content-Type': 'application/x-www-form-urlencoded' };
  }
  return {};
}

export const httpRequest = async <ResponseData = unknown>(
  url: string,
  data: HTTPRequestData
): Promise<HTTPRequestResponseData<ResponseData>> => {
  const { apiKey, apiSecret, apiSecretHashingAlgorithm, body, query } = data;
  const headers: GenericObject<unknown> = {
    ...(data.headers || {}),
    ...getContentTypeHeader(data)
  };
  const method = data.method || HttpMethod.GET;
  const requestConfig = {
    // return the error responses instead of throwing, so that they're handled by hasError and throwOnError
    validateStatus: (): boolean => true,
    ...(data.axiosConfig || {}),
    method,
    url
  };
  if (query && method === HttpMethod.GET) {
    requestConfig.params = query;
  } else if (body && method !== HttpMethod.GET) {
    requestConfig.data = body;
  }
  if (data.isJSON) {
    requestConfig.responseType = 'json';
  }
  if (apiKey) {
    headers.Authorization = getApiKeyAuthorizationHeader({
      apiKey,
      apiSecret,
      apiSecretHashingAlgorithm,
      body: requestConfig.data,
      method,
      query: requestConfig.params,
      url
    });
  }
  requestConfig.headers = headers as RawAxiosHeaders;
  const response = await axios(requestConfig);
  return buildResponseData<ResponseData>(response, data);
};
