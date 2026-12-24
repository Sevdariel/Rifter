import { inject } from '@angular/core';
import type { ResolveFn } from '@angular/router';

import { MatchHistoryFacade } from '../../../matches/facades/match-history.facade';

/** Preloads matches, reports, jobs and sync status before the view renders. */
export const matchListResolver: ResolveFn<void> = () => inject(MatchHistoryFacade).load();
