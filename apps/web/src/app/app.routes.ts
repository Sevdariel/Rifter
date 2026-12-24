import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: 'dev',
    loadChildren: () => import('./features/dev/routes/dev.routes').then((m) => m.devRoutes),
  },
  {
    path: 'matches',
    loadComponent: () =>
      import('./features/matches/views/match-history').then((m) => m.MatchHistory),
  },
  {
    path: 'reports/:matchId',
    loadComponent: () => import('./features/reports/views/match-report').then((m) => m.MatchReport),
  },
  { path: '', pathMatch: 'full', redirectTo: 'matches' },
];
