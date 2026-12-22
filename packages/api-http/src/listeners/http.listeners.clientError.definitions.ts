export interface HTTPClientError {
  code?: string;
  message?: string;
  rawPacket?: Buffer;
  reason?: string;
}

export enum HTTPClientErrorCode {
  ConnectionReset = 'ECONNRESET',
  HeaderOverflow = 'HPE_HEADER_OVERFLOW'
}
