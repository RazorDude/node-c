import crypto from 'node:crypto';
import { HttpStatus } from '@nestjs/common';

import qs from 'qs';

import { HttpMethod } from '../../definitions/common.constants.js';
import { GenericObject } from '../../definitions/common.definitions.js';
import { ApplicationError } from '../../definitions/common.errors.js';
import { GetRequestSignatureContentData } from '../getRequestSignatureContent/getRequestSignatureContent.definitions.js';
import { getRequestSignatureContent } from '../getRequestSignatureContent/getRequestSignatureContent.method.js';
import {
  HTTPRequestData,
  HTTPRequestResponseData
} from './httpRequest.definitions.js';

async function buildResponseData<ResponseData>(
  response: Response,
  data: HTTPRequestData
): Promise<HTTPRequestResponseData<ResponseData>> {
  const { status } = response;
  const hasError = status >= HttpStatus.BAD_REQUEST;
  const responseText = await response.text();
  const responseBody =
    responseText.length > 0 &&
    /json/i.test(response.headers.get('content-type') ?? '')
      ? JSON.parse(responseText)
      : responseText;
  const usefulResponse = {
    body: responseBody,
    headers: Object.fromEntries(response.headers),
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
  } else if (responseBody) {
    returnData.data = responseBody;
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
  const headers: GenericObject<string> = {
    ...data.headers,
    ...getContentTypeHeader(data)
  };
  const method = data.method || HttpMethod.GET;
  let requestBody: string | undefined;
  let requestURL = url;
  if (query && method === HttpMethod.GET) {
    requestURL = `${url}${url.indexOf('?') === -1 ? '?' : '&'}${qs.stringify(query)}`;
  } else if (body && method !== HttpMethod.GET) {
    requestBody = data.isFormData ? qs.stringify(body) : JSON.stringify(body);
  }
  if (apiKey) {
    headers.Authorization = getApiKeyAuthorizationHeader({
      apiKey,
      apiSecret,
      apiSecretHashingAlgorithm,
      body,
      method,
      query,
      url
    });
  }
  // fetch only uppercases the standard methods, so a lowercase "patch" would be sent as it is
  const response = await fetch(requestURL, {
    ...data.requestInit,
    body: requestBody,
    headers,
    method: method.toUpperCase()
  });
  return await buildResponseData<ResponseData>(response, data);
};
