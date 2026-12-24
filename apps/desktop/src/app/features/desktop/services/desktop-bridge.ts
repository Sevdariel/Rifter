import { Service } from '@angular/core';
import { invoke, isTauri } from '@tauri-apps/api/core';

import type { AppInfo, HealthStatus } from '../models/desktop.model';

@Service()
export class DesktopBridge {
  public readonly available = isTauri();

  public healthCheck(): Promise<HealthStatus> {
    return invoke<HealthStatus>('health_check');
  }

  public appInfo(): Promise<AppInfo> {
    return invoke<AppInfo>('app_info');
  }
}
