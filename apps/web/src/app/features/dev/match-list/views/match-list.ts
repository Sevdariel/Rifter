import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AppConfig } from '../../../config/services/app-config';
import { formatGameTime } from '../../../time/helpers/game-time';
import { QUEUE_NAMES } from '../../../matches/consts/match-list.const';
import { MatchHistoryFacade } from '../../../matches/facades/match-history.facade';

/** Dev-only match list: sync controls, analysis enqueue, job status, report links. */
@Component({
  selector: 'app-match-list',
  imports: [DatePipe, RouterLink],
  templateUrl: './match-list.html',
  styleUrl: './match-list.scss',
})
export class MatchList {
  private readonly destroyRef = inject(DestroyRef);
  protected readonly facade = inject(MatchHistoryFacade);
  protected readonly config = inject(AppConfig);

  public constructor() {
    this.facade.startPolling();
    this.destroyRef.onDestroy(() => this.facade.stopPolling());
  }

  protected queueName(queueId: number): string {
    return QUEUE_NAMES[queueId] ?? `Queue ${queueId}`;
  }

  protected duration(seconds: number | null): string {
    return seconds === null ? '—' : formatGameTime(seconds * 1000);
  }
}
