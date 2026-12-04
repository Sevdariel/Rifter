import { APP_CONFIG_DEFAULTS } from '../consts/app-config.const';
import type { AppConfigData } from '../models/app-config.model';

async function fetchConfigFile(path: string): Promise<Partial<AppConfigData>> {
  try {
    const response = await fetch(path);
    if (!response.ok) {
      return {};
    }
    return (await response.json()) as Partial<AppConfigData>;
  } catch {
    return {};
  }
}

/**
 * Fetches `config.json` (committed, empty secrets) overlaid by the optional
 * gitignored `config.local.json`, falling back to defaults per field.
 */
export async function loadAppConfigFiles(): Promise<AppConfigData> {
  const base = await fetchConfigFile('config.json');
  const local = await fetchConfigFile('config.local.json');
  return { ...APP_CONFIG_DEFAULTS, ...base, ...local };
}
