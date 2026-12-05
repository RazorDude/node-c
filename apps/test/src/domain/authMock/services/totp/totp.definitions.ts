import type { AppConfigDomainIAMMFATOTPAlgorithm } from '@node-c/core';

export interface DomainAuthMockTOTPEnrollData {
  otpauthUri: string;
}

export interface DomainAuthMockTOTPEnrollment {
  algorithm: AppConfigDomainIAMMFATOTPAlgorithm;
  digits: number;
  periodInSeconds: number;
  secret: Buffer;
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
