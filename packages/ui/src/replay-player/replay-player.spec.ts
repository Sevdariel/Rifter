import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ReplayClip, ReplayParticipant } from '@rifter/analysis';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ReplayPlayer } from './replay-player';

const participants: ReplayParticipant[] = Array.from({ length: 10 }, (_, index) => ({
  participantId: index + 1,
  team: index < 5 ? 100 : 200,
  championName: `Champion${index + 1}`,
}));
const clip: ReplayClip = {
  schemaVersion: 1,
  matchId: 'EUW1_42',
  gameVersion: '15.1.1',
  durationMs: 42_000,
  source: { requestedStart: 60_000, requestedEnd: 62_000, start: 30_000, end: 72_000 },
  participants,
  positions: [
    { t: 30_000, participantId: 1, x: 1000, y: 1000 },
    { t: 31_000, participantId: 1, x: 2000, y: 1000 },
    { t: 30_000, participantId: 2, x: 3000, y: 3000 },
  ],
  wards: [{ t: 35_000, id: 1, team: 100, x: 5000, y: 5000, expiresAt: 60_000 }],
  events: [{ t: 60_000, kind: 'champion-kill', participantId: 2, victimId: 1, x: 1000, y: 1000 }],
};

@Component({ imports: [ReplayPlayer], template: '<rif-replay-player [clip]="clip" [targetParticipantId]="1" />' })
class Host {
  public readonly clip = clip;
}

function canvasContext() {
  return {
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    rect: vi.fn(),
    fill: vi.fn(),
    arc: vi.fn(),
    fillText: vi.fn(),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
  };
}

function setup() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const host = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    host,
    player: host.querySelector('rif-replay-player') as HTMLElement,
  };
}

describe('ReplayPlayer', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function getContext() {
      return canvasContext() as unknown as CanvasRenderingContext2D;
    });
  });

  it('renders controls, progress, keyboard instructions and the text alternative', () => {
    const { host, player } = setup();
    expect(host.querySelector('canvas')).not.toBeNull();
    expect(host.textContent).toContain('0:00 / 0:42');
    expect(host.textContent).toContain('Champion2 killed Champion1');
    expect(host.querySelector('summary')?.textContent).toContain('Text alternative');
    expect(player.getAttribute('tabindex')).toBe('0');
    expect(player.getAttribute('role')).toBe('group');
  });

  it('seeks with the scrubber and keyboard', () => {
    const { fixture, host, player } = setup();
    const scrubber = host.querySelector<HTMLInputElement>('.scrubber')!;
    scrubber.value = '5000';
    scrubber.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(host.textContent).toContain('0:05 / 0:42');

    player.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(host.textContent).toContain('0:10 / 0:42');
    player.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(host.textContent).toContain('0:05 / 0:42');
  });

  it('toggles play state with the button and space key without playing past the end', () => {
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn(() => 1),
    );
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    const { fixture, host, player } = setup();
    const toggle = host.querySelector<HTMLButtonElement>('.control')!;
    toggle.click();
    fixture.detectChanges();
    expect(host.textContent).toContain('Pause');
    player.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(host.textContent).toContain('Play');
    vi.unstubAllGlobals();
  });
});
