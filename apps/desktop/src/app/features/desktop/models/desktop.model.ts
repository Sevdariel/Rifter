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

export interface DesktopUpdateMetadata {
  version: string;
  currentVersion: string;
  notes: string | null;
}

export type DesktopUpdateInstallState = 'idle' | 'installing' | 'installed' | 'failed';

export type DesktopUpdateDownloadEvent =
  | {
      event: 'Started';
      data: {
        contentLength: number | null;
      };
    }
  | {
      event: 'Progress';
      data: {
        chunkLength: number;
      };
    }
  | {
      event: 'Finished';
    };
