export interface DomainAuthMockTOTPEnrollData {
  otpauthUri: string;
}

export interface DomainAuthMockTOTPEnrollResult {
  accountName: string;
}

export interface DomainAuthMockTOTPGetCodeData {
  accountName: string;
  offsetSteps?: number;
  timeInSeconds?: number;
}

export interface DomainAuthMockTOTPGetCodeResult {
  code: string;
}
