import { TestBed } from '@angular/core/testing';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DesktopBridge } from './desktop-bridge';

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(),
  isTauri: vi.fn(),
  Channel: class<T> {
    public constructor(public readonly onmessage?: (response: T) => void) {}
  },
}));

describe('DesktopBridge', () => {
  beforeEach(() => vi.resetAllMocks());

  it('sends validated playback seconds, pause and speed to the native replay command', async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(invoke).mockResolvedValue(undefined);
    const bridge = TestBed.inject(DesktopBridge);

    await bridge.seekReplay({ timeMs: 90_500, paused: true, speed: 2 });

    expect(invoke).toHaveBeenCalledWith('seek_replay', { time: 90.5, paused: true, speed: 2 });
  });

  it('uses narrow update commands without endpoint or key input', async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(invoke).mockResolvedValue(null);
    const bridge = TestBed.inject(DesktopBridge);

    await bridge.checkDesktopUpdate();

    expect(invoke).toHaveBeenCalledWith('check_desktop_update');
  });

  it('passes download progress through a Tauri channel to the install command', async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(invoke).mockResolvedValue(undefined);
    const bridge = TestBed.inject(DesktopBridge);
    const events: string[] = [];

    await bridge.installDesktopUpdate((event) => events.push(event.event));

    const installCall = vi.mocked(invoke).mock.calls.find(([command]) => command === 'install_desktop_update');
    expect(installCall).toBeDefined();
    const options = installCall?.[1] as {
      onEvent: { onmessage?: (event: { event: string }) => void };
    };
    expect(options.onEvent.onmessage).toBeTypeOf('function');
    options.onEvent.onmessage?.({ event: 'Finished' });
    expect(events).toEqual(['Finished']);
  });

  it('passes upload credentials only to the native settings command', async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(invoke).mockResolvedValue(undefined);
    const bridge = TestBed.inject(DesktopBridge);

    await bridge.configureUpload('https://api.example.com', 'machine-token-123456');

    expect(invoke).toHaveBeenCalledWith('configure_upload', {
      baseUrl: 'https://api.example.com',
      token: 'machine-token-123456',
    });
  });
});
