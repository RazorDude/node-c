import qs from 'qs';

import { HttpMethod } from '../../definitions/common.constants.js';
import { GetRequestSignatureContentData } from './getRequestSignatureContent.definitions.js';

/**
 * Builds the content of an apiKey request signature - the query for GET requests and the body for the rest.
 * @param data (required) - The request method, query and body, and the fallback content for an empty query or body.
 * @returns The signature content.
 */
export function getRequestSignatureContent(
  data: GetRequestSignatureContentData
): string {
  const { body, fallback, method, query } = data;
  let signatureContent = '';
  if (method === HttpMethod.GET) {
    if (query) {
      signatureContent = qs.stringify(query);
    }
  } else if (body) {
    signatureContent =
      typeof body === 'object' ? JSON.stringify(body) : String(body);
  }
  return signatureContent.length > 0 ? signatureContent : fallback;
}
