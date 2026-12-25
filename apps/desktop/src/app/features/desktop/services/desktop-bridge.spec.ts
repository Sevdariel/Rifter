import { TestBed } from '@angular/core/testing';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DesktopBridge } from './desktop-bridge';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(), isTauri: vi.fn() }));

describe('DesktopBridge', () => {
  beforeEach(() => vi.resetAllMocks());

  it('sends validated playback seconds, pause and speed to the native replay command', async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(invoke).mockResolvedValue(undefined);
    const bridge = TestBed.inject(DesktopBridge);

    await bridge.seekReplay({ timeMs: 90_500, paused: true, speed: 2 });

    expect(invoke).toHaveBeenCalledWith('seek_replay', { time: 90.5, paused: true, speed: 2 });
  });
});
