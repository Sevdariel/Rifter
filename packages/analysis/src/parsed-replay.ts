import { z } from 'zod';

/**
 * Canonical parsed `.rofl` timeline contract. This is deliberately small and
 * render-oriented: the parser extracts what the coaching UI needs, not a raw
 * dump of every game packet. Positions are Summoner's Rift game coordinates,
 * timestamps are milliseconds from game start, and `team` is 100/200.
 */
export const PARSED_REPLAY_SCHEMA_VERSION = 1;

const coordinateSchema = z.number().finite().min(-2000).max(18000);
const timestampSchema = z.number().int().nonnegative();
const teamSchema = z.union([z.literal(100), z.literal(200)]);
const participantIdSchema = z.number().int().min(1).max(10);

export const replayParticipantSchema = z.strictObject({
  participantId: participantIdSchema,
  team: teamSchema,
  championName: z.string().min(1),
});
export type ReplayParticipant = z.infer<typeof replayParticipantSchema>;

export const replayPositionSchema = z.strictObject({
  t: timestampSchema,
  participantId: participantIdSchema,
  x: coordinateSchema,
  y: coordinateSchema,
});
export type ReplayPosition = z.infer<typeof replayPositionSchema>;

export const replayWardSchema = z.strictObject({
  t: timestampSchema,
  id: z.number().int().nonnegative(),
  team: teamSchema,
  x: coordinateSchema,
  y: coordinateSchema,
  expiresAt: timestampSchema.optional(),
  destroyedAt: timestampSchema.optional(),
});
export type ReplayWard = z.infer<typeof replayWardSchema>;

export const replayEventKindSchema = z.enum([
  'champion-kill',
  'ward-placed',
  'ward-destroyed',
  'elite-monster-kill',
  'building-kill',
]);
export type ReplayEventKind = z.infer<typeof replayEventKindSchema>;

export const replayTimelineEventSchema = z.strictObject({
  t: timestampSchema,
  kind: replayEventKindSchema,
  participantId: participantIdSchema.optional(),
  victimId: participantIdSchema.optional(),
  team: teamSchema.optional(),
  x: coordinateSchema.optional(),
  y: coordinateSchema.optional(),
  label: z.string().min(1).optional(),
});
export type ReplayTimelineEvent = z.infer<typeof replayTimelineEventSchema>;

export const parsedReplaySchema = z
  .strictObject({
    schemaVersion: z.literal(PARSED_REPLAY_SCHEMA_VERSION),
    matchId: z.string().min(1),
    gameVersion: z.string().min(1),
    durationMs: timestampSchema,
    participants: z.array(replayParticipantSchema).length(10),
    positions: z.array(replayPositionSchema),
    wards: z.array(replayWardSchema),
    events: z.array(replayTimelineEventSchema),
  })
  .refine(
    (replay) => {
      const participants = new Set(replay.participants.map((participant) => participant.participantId));
      return replay.positions.every((position) => participants.has(position.participantId));
    },
    { message: 'positions must reference declared participants' },
  )
  .refine((replay) => isOrdered(replay.positions.map((position) => position.t)), {
    message: 'positions must be ordered by timestamp',
  })
  .refine((replay) => isOrdered(replay.events.map((event) => event.t)), {
    message: 'events must be ordered by timestamp',
  });
export type ParsedReplay = z.infer<typeof parsedReplaySchema>;

export interface ReplayClipWindow {
  tStart: number;
  tEnd: number;
}

export const REPLAY_CLIP_PRE_ROLL_MS = 30_000;
export const REPLAY_CLIP_POST_ROLL_MS = 10_000;

/**
 * Cut a parsed replay to the canonical coaching fragment window
 * `[t_start - 30s, t_end + 10s]`, clamped to replay bounds. The first position
 * is carried forward to the fragment start for each visible participant so
 * playback starts with a complete board instead of an empty map.
 */
export function sliceReplayClip(replay: ParsedReplay, window: ReplayClipWindow) {
  if (!Number.isInteger(window.tStart) || !Number.isInteger(window.tEnd) || window.tStart < 0) {
    throw new Error('Invalid replay clip window');
  }
  if (window.tEnd < window.tStart) throw new Error('Replay clip end must be after start');
  if (window.tStart > replay.durationMs) throw new Error('Replay clip starts after the replay ends');

  const start = Math.max(0, window.tStart - REPLAY_CLIP_PRE_ROLL_MS);
  const end = Math.min(replay.durationMs, window.tEnd + REPLAY_CLIP_POST_ROLL_MS);
  const seed = new Map<number, ReplayPosition>();
  const positions: ReplayPosition[] = [];

  for (const position of replay.positions) {
    if (position.t <= start) {
      seed.set(position.participantId, position);
      continue;
    }
    if (position.t > end) break;
    positions.push(position);
  }

  for (const [participantId, position] of seed) {
    positions.unshift({ ...position, participantId, t: start });
  }
  positions.sort((a, b) => a.t - b.t || a.participantId - b.participantId);

  const events = replay.events.filter((event) => event.t >= start && event.t <= end);
  const wards = replay.wards.filter((ward) => {
    const until = ward.destroyedAt ?? ward.expiresAt ?? Number.POSITIVE_INFINITY;
    return ward.t <= end && until >= start;
  });

  return {
    schemaVersion: replay.schemaVersion,
    matchId: replay.matchId,
    gameVersion: replay.gameVersion,
    durationMs: end - start,
    source: {
      requestedStart: window.tStart,
      requestedEnd: window.tEnd,
      start,
      end,
    },
    participants: replay.participants,
    positions,
    wards,
    events,
  };
}

export const replayClipSchema = z.strictObject({
  schemaVersion: z.literal(PARSED_REPLAY_SCHEMA_VERSION),
  matchId: z.string().min(1),
  gameVersion: z.string().min(1),
  durationMs: timestampSchema,
  source: z.strictObject({
    requestedStart: timestampSchema,
    requestedEnd: timestampSchema,
    start: timestampSchema,
    end: timestampSchema,
  }),
  participants: z.array(replayParticipantSchema).length(10),
  positions: z.array(replayPositionSchema),
  wards: z.array(replayWardSchema),
  events: z.array(replayTimelineEventSchema),
});
export type ReplayClip = z.infer<typeof replayClipSchema>;

function isOrdered(values: number[]): boolean {
  return values.every((value, index) => index === 0 || values[index - 1] <= value);
}
