export interface DataAuditUserLoginLogsGetStatisticsOptions {
  filters: { userId: number };
}

export interface DataAuditUserLoginLogsStatistics {
  // null for a user without logins
  averageDurationInSeconds: number | null;
  loginCount: number;
  mfaLoginCount: number;
}
