import { Routes } from '@angular/router';

import { matchListResolver } from '../match-list/resolvers/match-list.resolver';
import { reportResolver } from '../report/resolvers/report.resolver';

/** Dev-harness routes — not product UI, exempt from the design gate. */
export const devRoutes: Routes = [
  {
    path: 'matches',
    loadComponent: () => import('../match-list/views/match-list').then((m) => m.MatchList),
    resolve: { preload: matchListResolver },
  },
  {
    path: 'reports/:matchId',
    loadComponent: () => import('../report/views/report').then((m) => m.Report),
    resolve: { preload: reportResolver },
  },
  { path: '', pathMatch: 'full', redirectTo: 'matches' },
];
