import { Service } from '@angular/core';
import { Channel, invoke, isTauri } from '@tauri-apps/api/core';

import type {
  AppInfo,
  DesktopSettings,
  DesktopUpdateDownloadEvent,
  DesktopUpdateMetadata,
  HealthStatus,
  ReplayPlayback,
} from '../models/desktop.model';

@Service()
export class DesktopBridge {
  public readonly available = isTauri();

  public healthCheck(): Promise<HealthStatus> {
    return invoke<HealthStatus>('health_check');
  }

  public appInfo(): Promise<AppInfo> {
    return invoke<AppInfo>('app_info');
  }

  public seekReplay(playback: ReplayPlayback): Promise<void> {
    return invoke<void>('seek_replay', {
      time: playback.timeMs / 1000,
      paused: playback.paused,
      speed: playback.speed,
    });
  }

  public desktopSettings(): Promise<DesktopSettings> {
    return invoke<DesktopSettings>('get_desktop_settings');
  }

  public setRecordingEnabled(enabled: boolean): Promise<void> {
    return invoke<void>('set_recording_enabled', { enabled });
  }

  public setSyncEnabled(enabled: boolean): Promise<void> {
    return invoke<void>('set_sync_enabled', { enabled });
  }

  public configureUpload(baseUrl: string, token: string): Promise<void> {
    return invoke<void>('configure_upload', { baseUrl, token });
  }

  public clearUpload(): Promise<void> {
    return invoke<void>('clear_upload');
  }

  public checkDesktopUpdate(): Promise<DesktopUpdateMetadata | null> {
    return invoke<DesktopUpdateMetadata | null>('check_desktop_update');
  }

  public installDesktopUpdate(onDownloadEvent: (event: DesktopUpdateDownloadEvent) => void): Promise<void> {
    const channel = new Channel<DesktopUpdateDownloadEvent>(onDownloadEvent);
    return invoke<void>('install_desktop_update', { onEvent: channel });
  }
}
