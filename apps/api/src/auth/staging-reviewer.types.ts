export interface StagingReviewerLoginResult {
  sessionToken: string;
  expiresAt: Date;
  redirectUrl: string;
}

export interface StagingReviewerConfig {
  code: string;
  redirectUrl: string;
  sessionTtlHours: number;
}
