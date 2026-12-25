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
