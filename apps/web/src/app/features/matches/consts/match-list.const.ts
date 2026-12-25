import type { MatchListState } from '../models/match-list.model';

export const QUEUE_NAMES: Readonly<Record<number, string>> = {
  400: 'Normal Draft',
  420: 'Ranked Solo',
  430: 'Normal Blind',
  440: 'Ranked Flex',
  490: 'Quickplay',
  700: 'Clash',
};

export const POLL_MS = 3000;

export const SYNC_RECENT_COUNT = 5;

export const INITIAL_MATCH_LIST_STATE: MatchListState = {
  matches: [],
  reports: [],
  jobs: [],
  syncStatus: null,
  busy: false,
  error: null,
  errorStatus: null,
};
