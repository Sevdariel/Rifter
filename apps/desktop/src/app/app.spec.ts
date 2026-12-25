import { TestBed } from '@angular/core/testing';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { App } from './app';

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(),
  isTauri: vi.fn(),
  Channel: class<T> {
    public constructor(public readonly onmessage?: (response: T) => void) {}
  },
}));

function mockDesktopIpc() {
  vi.mocked(invoke).mockImplementation((command) => {
    switch (command) {
      case 'health_check':
        return Promise.resolve({ status: 'ok' });
      case 'app_info':
        return Promise.resolve({ name: 'Rifter', version: '0.0.0' });
      case 'get_desktop_settings':
        return Promise.resolve({
          recordingEnabled: false,
          syncEnabled: false,
          apiBaseUrl: null,
          uploadConfigured: false,
        });
      case 'check_desktop_update':
        return Promise.resolve(null);
      default:
        return Promise.reject(new Error(`Unexpected command: ${command}`));
    }
  });
}

describe('Desktop shell', () => {
  beforeEach(() => vi.resetAllMocks());

  async function render() {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('checks the native runtime and shows its version', async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    mockDesktopIpc();

    const fixture = await render();
    const host = fixture.nativeElement as HTMLElement;
    await vi.waitFor(() => {
      expect(host.querySelector('[role=status]')?.textContent).toContain('Rifter 0.0.0');
    });

    expect(invoke).toHaveBeenCalledWith('health_check');
    expect(invoke).toHaveBeenCalledWith('app_info');
  });

  it('does not call IPC in a browser', async () => {
    vi.mocked(isTauri).mockReturnValue(false);

    expect((await render()).nativeElement.textContent).toContain('only available in the native app');
    expect(invoke).not.toHaveBeenCalled();
  });

  it('shows a safe fallback when a native command fails', async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(invoke).mockRejectedValue(new Error('IPC rejected'));

    const fixture = await render();
    const host = fixture.nativeElement as HTMLElement;
    await vi.waitFor(() => {
      expect(host.querySelector('[role=alert]')?.textContent).toContain('Could not connect');
    });
    expect(host.textContent).not.toContain('IPC rejected');
  });
});
