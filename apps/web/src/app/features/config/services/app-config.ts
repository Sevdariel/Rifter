import { Service } from '@angular/core';

import { APP_CONFIG_DEFAULTS } from '../consts/app-config.const';
import { loadAppConfigFiles } from '../helpers/app-config-loader';
import type { AppConfigData } from '../models/app-config.model';

/** Holds the runtime configuration once loaded; exposes typed accessors. */
@Service()
export class AppConfig {
  private config: AppConfigData = APP_CONFIG_DEFAULTS;

  public async load(): Promise<void> {
    this.config = await loadAppConfigFiles();
  }

  public get apiBaseUrl(): string {
    return this.config.apiBaseUrl.replace(/\/+$/, '');
  }

  public get apiToken(): string {
    return this.config.apiToken;
  }

  public get sentryDsn(): string {
    return this.config.sentryDsn;
  }

  /** True when no API token is configured — the harness shows a warning instead of 401s. */
  public get isConfigured(): boolean {
    return this.config.apiToken.length > 0;
  }
}
