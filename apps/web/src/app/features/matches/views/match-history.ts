import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { PROMPT_VERSION, REPORT_CONTRACT_VERSION } from '@rifter/analysis';
import {
  Badge,
  Button,
  Input,
  Modal,
  Panel,
  Select,
  Spinner,
  Table,
  Toast,
  type SelectOption,
} from '@rifter/ui';
import type {} from '@angular/localize';
import { finalize } from 'rxjs';

import { AppConfig } from '../../config/services/app-config';
import type { ReportSummary } from '../../reports/models/reports-api.model';
import { formatGameTime } from '../../time/helpers/game-time';
import { QUEUE_NAMES } from '../consts/match-list.const';
import { MatchHistoryFacade } from '../facades/match-history.facade';
import type { MatchRow } from '../models/match-list.model';
import { MatchListStore } from '../stores/match-list.store';

const STATUS_OPTIONS: readonly SelectOption[] = [
  { value: 'idle', label: $localize`Not analyzed` },
  { value: 'queued', label: $localize`Queued` },
  { value: 'running', label: $localize`Analyzing` },
  { value: 'succeeded', label: $localize`Ready` },
  { value: 'failed', label: $localize`Failed` },
];

@Component({
  selector: 'app-match-history',
  imports: [
    Badge,
    Button,
    DatePipe,
    Input,
    Modal,
    Panel,
    RouterLink,
    Select,
    Spinner,
    Table,
    Toast,
  ],
  providers: [MatchHistoryFacade, MatchListStore],
  templateUrl: './match-history.html',
  styleUrl: './match-history.scss',
})
export class MatchHistory {
  private readonly destroyRef = inject(DestroyRef);
  private readonly config = inject(AppConfig);
  protected readonly facade = inject(MatchHistoryFacade);
  private readonly syncDialog = viewChild(Modal);
  protected readonly loginUrl = `${this.config.apiBaseUrl}/auth/rso/login`;
  protected readonly unauthenticated = computed(() => this.facade.errorStatus() === 401);
  protected readonly statusOptions = STATUS_OPTIONS;
  protected readonly search = signal('');
  protected readonly queue = signal('');
  protected readonly status = signal('');
  protected readonly loading = signal(true);
  protected readonly dismissed = signal(false);
  protected readonly syncing = computed(() => this.facade.syncStatus()?.running === true);
  protected readonly readOnly = computed(() => this.facade.syncStatus()?.writeAllowed === false);
  protected readonly hasError = computed(() => {
    const sync = this.facade.syncStatus();
    return Boolean(this.facade.error() || sync?.failed || sync?.lastError);
  });
  protected readonly queueOptions = computed(() =>
    [...new Set(this.facade.rows().map(({ match }) => match.queueId))]
      .sort((a, b) => a - b)
      .map((queueId) => ({ value: String(queueId), label: this.queueName(queueId) })),
  );
  protected readonly rows = computed(() => {
    const query = this.search().trim().toLowerCase();
    return this.facade
      .rows()
      .filter(
        (row) =>
          (!query ||
            row.match.matchId.toLowerCase().includes(query) ||
            this.queueName(row.match.queueId).toLowerCase().includes(query)) &&
          (!this.queue() || String(row.match.queueId) === this.queue()) &&
          (!this.status() || this.jobState(row) === this.status()),
      );
  });

  public constructor() {
    this.load();
    this.facade.startPolling();
    this.destroyRef.onDestroy(() => this.facade.stopPolling());
  }

  protected load(): void {
    this.dismissed.set(false);
    this.loading.set(true);
    this.facade
      .load()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe();
  }

  protected openSyncDialog(): void {
    this.syncDialog()?.open();
  }

  protected closeSyncDialog(): void {
    this.syncDialog()?.close();
  }

  protected confirmSyncAll(): void {
    this.closeSyncDialog();
    this.sync(true);
  }

  protected sync(all: boolean): void {
    this.dismissed.set(false);
    if (all) this.facade.syncAll();
    else this.facade.syncRecent();
  }

  protected analyze(matchId: string): void {
    this.dismissed.set(false);
    this.facade.analyze(matchId);
  }

  protected queueName(queueId: number): string {
    return QUEUE_NAMES[queueId] ?? `Queue ${queueId}`;
  }

  protected duration(seconds: number | null): string {
    return seconds === null ? '—' : formatGameTime(seconds * 1000);
  }

  protected jobState(row: MatchRow): string {
    return row.job?.status ?? (row.report ? 'succeeded' : 'idle');
  }

  protected isOlderReport(report: ReportSummary): boolean {
    return (
      report.contractVersion < REPORT_CONTRACT_VERSION ||
      (report.contractVersion === REPORT_CONTRACT_VERSION && report.promptVersion < PROMPT_VERSION)
    );
  }
}
