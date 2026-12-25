import { Service } from '@angular/core';
import { invoke, isTauri } from '@tauri-apps/api/core';

import type { AppInfo, HealthStatus, ReplayPlayback } from '../models/desktop.model';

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
}
