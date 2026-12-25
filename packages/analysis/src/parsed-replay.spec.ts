import { describe, expect, it } from 'vitest';
import {
  parsedReplaySchema,
  replayClipSchema,
  sliceReplayClip,
  type ParsedReplay,
  type ReplayParticipant,
} from './parsed-replay.js';

const participants: ReplayParticipant[] = Array.from({ length: 10 }, (_, index) => ({
  participantId: index + 1,
  team: index < 5 ? 100 : 200,
  championName: `Champion${index + 1}`,
}));

const replay: ParsedReplay = {
  schemaVersion: 1,
  matchId: 'EUW1_42',
  gameVersion: '15.1.1',
  durationMs: 100_000,
  participants,
  positions: [
    { t: 1_000, participantId: 1, x: 1000, y: 1000 },
    { t: 2_000, participantId: 2, x: 2000, y: 2000 },
    { t: 35_000, participantId: 1, x: 3000, y: 3000 },
    { t: 65_000, participantId: 1, x: 4000, y: 4000 },
  ],
  wards: [
    { t: 20_000, id: 1, team: 100, x: 5000, y: 5000, expiresAt: 50_000 },
    { t: 90_000, id: 2, team: 200, x: 6000, y: 6000, expiresAt: 120_000 },
  ],
  events: [
    { t: 25_000, kind: 'ward-placed', participantId: 1, team: 100, x: 5000, y: 5000 },
    { t: 60_000, kind: 'champion-kill', participantId: 2, victimId: 1, x: 4000, y: 4000 },
  ],
};

describe('parsed replay contract', () => {
  it('accepts ordered ten-player timeline data', () => {
    expect(parsedReplaySchema.parse(replay).matchId).toBe('EUW1_42');
  });

  it('rejects unknown position participants and unordered positions', () => {
    expect(
      parsedReplaySchema.safeParse({
        ...replay,
        positions: [{ t: 0, participantId: 11, x: 0, y: 0 }],
      }).success,
    ).toBe(false);
    expect(
      parsedReplaySchema.safeParse({
        ...replay,
        positions: [replay.positions[2], replay.positions[0]],
      }).success,
    ).toBe(false);
  });
});

describe('sliceReplayClip', () => {
  it('cuts 30 seconds before and 10 seconds after the moment', () => {
    const clip = sliceReplayClip(replay, { tStart: 60_000, tEnd: 62_000 });
    expect(clip.source).toEqual({ requestedStart: 60_000, requestedEnd: 62_000, start: 30_000, end: 72_000 });
    expect(clip.durationMs).toBe(42_000);
    expect(clip.positions.map((position) => position.t)).toEqual([30_000, 30_000, 35_000, 65_000]);
    expect(clip.positions.slice(0, 2)).toEqual([
      { t: 30_000, participantId: 1, x: 1000, y: 1000 },
      { t: 30_000, participantId: 2, x: 2000, y: 2000 },
    ]);
    expect(clip.events).toHaveLength(1);
    expect(clip.wards).toHaveLength(1);
    expect(replayClipSchema.parse(clip).matchId).toBe('EUW1_42');
  });

  it('clamps windows to replay bounds and rejects reversed windows', () => {
    expect(sliceReplayClip(replay, { tStart: 1_000, tEnd: 99_000 }).source).toMatchObject({ start: 0, end: 100_000 });
    expect(() => sliceReplayClip(replay, { tStart: 60_000, tEnd: 59_000 })).toThrow(/after start/);
  });
});
