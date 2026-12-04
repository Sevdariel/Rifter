import { inject } from '@angular/core';
import type { ResolveFn } from '@angular/router';

import { MatchListFacade } from '../facades/match-list.facade';

/** Preloads matches, reports, jobs and sync status before the view renders. */
export const matchListResolver: ResolveFn<void> = () => inject(MatchListFacade).load();
