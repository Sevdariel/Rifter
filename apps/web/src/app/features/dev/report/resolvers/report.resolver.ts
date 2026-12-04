import { inject } from '@angular/core';
import type { ResolveFn } from '@angular/router';

import { ReportFacade } from '../facades/report.facade';

/** Preloads the report for the route's matchId before the view renders. */
export const reportResolver: ResolveFn<void> = (route) => {
  const matchId = route.paramMap.get('matchId') ?? '';
  return inject(ReportFacade).load(matchId);
};
