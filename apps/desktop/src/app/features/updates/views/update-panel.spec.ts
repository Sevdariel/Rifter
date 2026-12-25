import { TestBed } from '@angular/core/testing';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { DesktopUpdateDownloadEvent, DesktopUpdateMetadata } from '../../desktop/models/desktop.model';
import { UpdatePanel } from './update-panel';

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(),
  isTauri: vi.fn(),
  Channel: class<T> {
    public constructor(public readonly onmessage?: (response: T) => void) {}
  },
}));

const availableUpdate: DesktopUpdateMetadata = {
  version: '1.2.3',
  currentVersion: '1.2.2',
  notes: 'Security and reliability fixes',
};

function mockRuntime(update: DesktopUpdateMetadata | null, installError?: Error) {
  vi.mocked(isTauri).mockReturnValue(true);
  vi.mocked(invoke).mockImplementation((command: string) => {
    if (command === 'check_desktop_update') {
      return Promise.resolve(update);
    }
    if (command === 'install_desktop_update') {
      return installError ? Promise.reject(installError) : Promise.resolve(undefined);
    }
    return Promise.resolve(undefined);
  });
}

async function render() {
  const fixture = TestBed.createComponent(UpdatePanel);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
}

function installChannel() {
  const installCall = vi.mocked(invoke).mock.calls.find(([command]) => command === 'install_desktop_update');
  return (
    installCall?.[1] as {
      onEvent: { onmessage?: (event: DesktopUpdateDownloadEvent) => void };
    }
  ).onEvent.onmessage;
}

describe('UpdatePanel', () => {
  beforeEach(() => vi.resetAllMocks());

  it('shows an available signed update and installs it only after user action', async () => {
    mockRuntime(availableUpdate);
    const fixture = await render();
    const host = fixture.nativeElement as HTMLElement;
    const installButton = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find((button) =>
      button.textContent?.includes('Install update'),
    );

    expect(host.textContent).toContain('Version 1.2.3 is available.');
    expect(host.textContent).toContain('release signature');
    expect(invoke).toHaveBeenCalledWith('check_desktop_update');
    expect(invoke).not.toHaveBeenCalledWith('install_desktop_update', expect.anything());

    installButton?.click();
    const onmessage = installChannel();
    expect(onmessage).toBeTypeOf('function');
    onmessage?.({ event: 'Started', data: { contentLength: 200 } });
    onmessage?.({ event: 'Progress', data: { chunkLength: 50 } });
    fixture.detectChanges();

    expect(host.querySelector('progress')?.getAttribute('value')).toBe('25');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.textContent).toContain('Restart Rifter');
  });

  it('shows up-to-date state without exposing update internals', async () => {
    mockRuntime(null);
    const fixture = await render();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Rifter is up to date.');
    expect(host.querySelector('button')?.textContent).toContain('Check again');
  });

  it('shows a safe failure without leaking native errors', async () => {
    mockRuntime(availableUpdate, new Error('signature verification failed'));
    const fixture = await render();
    const host = fixture.nativeElement as HTMLElement;
    const installButton = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find((button) =>
      button.textContent?.includes('Install update'),
    );

    installButton?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(host.querySelector('[role=alert]')?.textContent).toContain('current application was left unchanged');
    expect(host.textContent).toContain('Check for updates before retrying');
    expect(installButton?.disabled).toBe(true);
    expect(host.textContent).not.toContain('signature verification failed');
  });

  it('reports unavailable updates without applying anything in the browser', async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    const fixture = await render();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('only available in the native app');
    expect(invoke).not.toHaveBeenCalled();
  });
});
