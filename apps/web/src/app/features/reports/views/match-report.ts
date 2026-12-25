import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { of } from 'rxjs';
import { RouterLink } from '@angular/router';
import { Badge, Button, Panel, ReplayPlayer, Spinner } from '@rifter/ui';

import { formatGameTime } from '../../time/helpers/game-time';
import { MatchReportFacade } from '../facades/match-report.facade';

@Component({
  selector: 'app-match-report',
  imports: [Badge, Button, DatePipe, DecimalPipe, Panel, ReplayPlayer, RouterLink, Spinner],
  templateUrl: './match-report.html',
  styleUrl: './match-report.scss',
})
export class MatchReport {
  private readonly facade = inject(MatchReportFacade);
  public readonly matchId = input.required<string>();
  protected readonly report = rxResource({
    params: () => this.matchId(),
    stream: ({ params }) => this.facade.load(params),
  });
  protected readonly player = computed(() =>
    this.report.hasValue()
      ? this.report.value().match?.participants.find((player) => player.isTarget)
      : undefined,
  );
  protected readonly duration = computed(() => {
    const match = this.report.hasValue() ? this.report.value().match : null;
    return match ? formatGameTime(match.gameDurationMs) : '—';
  });
  protected readonly moments = computed(() => {
    const report = this.report.hasValue() ? this.report.value().detail.report : null;
    return (
      report?.moments.map((moment, index) => ({
        ...moment,
        index,
        isPriority: index === report.topPriority,
        range: `${formatGameTime(moment.t_start)} – ${formatGameTime(moment.t_end)}`,
      })) ?? []
    );
  });
  protected readonly priority = computed(() => this.moments().find((moment) => moment.isPriority));
  protected readonly otherMoments = computed(() =>
    this.moments().filter((moment) => !moment.isPriority),
  );
  protected readonly selectedMoment = signal<{ t_start: number; t_end: number } | null>(null);
  protected readonly clip = rxResource({
    params: () => ({ matchId: this.matchId(), moment: this.selectedMoment() }),
    stream: ({ params }) =>
      params.moment
        ? this.facade.loadClip(params.matchId, params.moment.t_start, params.moment.t_end)
        : of(null),
  });

  protected selectMoment(moment: { t_start: number; t_end: number }): void {
    this.selectedMoment.set({ t_start: moment.t_start, t_end: moment.t_end });
  }
}
