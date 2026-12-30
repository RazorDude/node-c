export interface DomainAuthMockOAuth2AccessTokenPayload {
  cid: string;
  sub: string;
}

export interface DomainAuthMockOAuth2AuthorizeData {
  clientId: string;
  codeChallenge?: string;
  codeChallengeMethod?: string;
  // the email of the user to log in - the mock has no login page
  loginHint?: string;
  nonce?: string;
  redirectUri: string;
  responseType: string;
  scope: string;
  state: string;
}

export enum DomainAuthMockOAuth2CodeChallengeMethod {
  S256 = 'S256'
}

export enum DomainAuthMockOAuth2Error {
  AccessDenied = 'access_denied'
}

export enum DomainAuthMockOAuth2GrantType {
  AuthorizationCode = 'authorization_code',
  RefreshToken = 'refresh_token'
}

export enum DomainAuthMockOAuth2HashAlgorithm {
  SHA256 = 'sha256'
}

export enum DomainAuthMockOAuth2JWTType {
  JWT = 'JWT'
}

export interface DomainAuthMockOAuth2RefreshTokenPayload extends DomainAuthMockOAuth2TokenSubject {
  tokenName?: string;
}

export enum DomainAuthMockOAuth2ResponseType {
  Code = 'code'
}

export enum DomainAuthMockOAuth2Scope {
  Profile = 'profile'
}

export interface DomainAuthMockOAuth2TokenData {
  clientId?: string;
  clientSecret?: string;
  code?: string;
  codeVerifier?: string;
  grantType?: string;
  redirectUri?: string;
  refreshToken?: string;
}

export enum DomainAuthMockOAuth2TokenName {
  AccessToken = 'access_token',
  IdToken = 'id_token',
  RefreshToken = 'refresh_token'
}

export interface DomainAuthMockOAuth2TokenResponseOverrides {
  accessTokenAudience?: string;
  expiresInSeconds?: number;
  omittedTokens?: DomainAuthMockOAuth2TokenName[];
}

// the response of Okta's token endpoint
export interface DomainAuthMockOAuth2TokenResult {
  access_token?: string;
  expires_in: number;
  id_token?: string;
  refresh_token?: string;
  scope: string;
  token_type: DomainAuthMockOAuth2TokenType;
}

export enum DomainAuthMockOAuth2TokenSigningAlgorithm {
  HS256 = 'HS256'
}

export interface DomainAuthMockOAuth2TokenSubject {
  email: string;
  name: string;
  nonce?: string;
  scope: string;
}

export enum DomainAuthMockOAuth2TokenType {
  Bearer = 'Bearer'
}

export interface DomainAuthMockOAuth2UserInfo {
  phone_number?: string;
  sub: string;
}

export interface DomainAuthMockOAuth2UserInfoData {
  accessToken?: string;
}

export interface DomainAuthMockOAuth2UserInfoOverrides {
  isUnavailable?: boolean;
  phoneNumber?: string;
}
