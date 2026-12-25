import { TestBed } from '@angular/core/testing';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { DesktopSettings } from '../../desktop/models/desktop.model';
import { SettingsPanel } from './settings-panel';

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(),
  isTauri: vi.fn(),
  Channel: class<T> {
    public constructor(public readonly onmessage?: (response: T) => void) {}
  },
}));

const configured: DesktopSettings = {
  recordingEnabled: true,
  syncEnabled: true,
  apiBaseUrl: 'https://api.example.com',
  uploadConfigured: true,
};

function mockRuntime(settings: DesktopSettings = configured) {
  vi.mocked(isTauri).mockReturnValue(true);
  vi.mocked(invoke).mockImplementation((command: string) => {
    if (command === 'get_desktop_settings') {
      return Promise.resolve(settings);
    }
    return Promise.resolve(undefined);
  });
}

async function render() {
  const fixture = TestBed.createComponent(SettingsPanel);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
}

describe('SettingsPanel', () => {
  beforeEach(() => vi.resetAllMocks());

  it('shows recording and sync settings and sends toggle changes immediately', async () => {
    mockRuntime();
    const fixture = await render();
    const host = fixture.nativeElement as HTMLElement;
    const [recording, sync] = Array.from(host.querySelectorAll<HTMLInputElement>('input[type=checkbox]'));

    expect(recording.checked).toBe(true);
    expect(sync.checked).toBe(true);
    recording.checked = false;
    recording.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(invoke).toHaveBeenCalledWith('set_recording_enabled', { enabled: false });

    sync.checked = false;
    sync.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(invoke).toHaveBeenCalledWith('set_sync_enabled', { enabled: false });
  });

  it('saves credentials through the native command without rendering the token', async () => {
    mockRuntime({ ...configured, syncEnabled: false, uploadConfigured: false });
    const fixture = await render();
    const host = fixture.nativeElement as HTMLElement;
    const [baseUrl, token] = Array.from(host.querySelectorAll<HTMLInputElement>('rif-input input'));

    baseUrl.value = 'https://api.example.com';
    baseUrl.dispatchEvent(new Event('input'));
    token.value = 'machine-token-123456';
    token.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (host.querySelector('form') as HTMLFormElement).dispatchEvent(new SubmitEvent('submit', { cancelable: true }));
    await fixture.whenStable();

    expect(invoke).toHaveBeenCalledWith('configure_upload', {
      baseUrl: 'https://api.example.com',
      token: 'machine-token-123456',
    });
    expect(token.type).toBe('password');
    expect(host.textContent).not.toContain('machine-token-123456');
  });

  it('disables sync when credentials are not configured', async () => {
    mockRuntime({ ...configured, syncEnabled: false, uploadConfigured: false });
    const fixture = await render();
    const sync = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>('input[type=checkbox]')[1];

    expect(sync.disabled).toBe(true);
  });
});
