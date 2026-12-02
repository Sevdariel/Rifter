import type { AppConfigData } from '../models/app-config.model';

/** Config used when neither config.json nor config.local.json provides a value. */
export const APP_CONFIG_DEFAULTS: AppConfigData = {
  apiBaseUrl: 'http://localhost:3000',
  apiToken: '',
  sentryDsn: '',
};
