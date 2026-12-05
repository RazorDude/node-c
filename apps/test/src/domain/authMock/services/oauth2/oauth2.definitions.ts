export interface DomainAuthMockOAuth2TokenResponseOverrides {
  accessTokenAudience?: string;
  expiresInSeconds?: number;
  omittedTokens?: string[];
}

export interface DomainAuthMockOAuth2AuthorizationCodeData {
  codeChallenge?: string;
  email: string;
  name: string;
  nonce?: string;
  redirectUri: string;
  scope: string;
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

export interface DomainAuthMockOAuth2TokenData {
  clientId?: string;
  clientSecret?: string;
  code?: string;
  codeVerifier?: string;
  grantType?: string;
  redirectUri?: string;
}

// the response of Okta's token endpoint
export interface DomainAuthMockOAuth2TokenResult {
  access_token?: string;
  expires_in: number;
  id_token?: string;
  refresh_token?: string;
  scope: string;
  token_type: 'Bearer';
}
