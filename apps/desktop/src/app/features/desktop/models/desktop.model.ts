export interface AppInfo {
  name: string;
  version: string;
}

export interface HealthStatus {
  status: 'ok';
}

export interface ReplayPlayback {
  timeMs: number;
  paused: boolean;
  speed: number;
}

export interface DesktopSettings {
  recordingEnabled: boolean;
  syncEnabled: boolean;
  apiBaseUrl: string | null;
  uploadConfigured: boolean;
}
