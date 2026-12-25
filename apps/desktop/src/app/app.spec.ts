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

describe('Desktop shell', () => {
  beforeEach(() => vi.resetAllMocks());

  async function render() {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('checks the native runtime and shows its version', async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(invoke)
      .mockResolvedValueOnce({ status: 'ok' })
      .mockResolvedValueOnce({ name: 'Rifter', version: '0.0.0' });

    const host = await render();

    expect(invoke).toHaveBeenCalledWith('health_check');
    expect(invoke).toHaveBeenCalledWith('app_info');
    expect(host.querySelector('[role=status]')?.textContent).toContain('Rifter 0.0.0');
  });

  it('does not call IPC in a browser', async () => {
    vi.mocked(isTauri).mockReturnValue(false);

    expect((await render()).textContent).toContain('only available in the native app');
    expect(invoke).not.toHaveBeenCalled();
  });

  it('shows a safe fallback when a native command fails', async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(invoke).mockRejectedValue(new Error('IPC rejected'));

    const host = await render();

    expect(host.querySelector('[role=alert]')?.textContent).toContain('Could not connect');
    expect(host.textContent).not.toContain('IPC rejected');
  });
});
