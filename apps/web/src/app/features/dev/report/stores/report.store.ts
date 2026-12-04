import { Service, computed, signal } from '@angular/core';

import { INITIAL_REPORT_STATE } from '../consts/report.const';
import type { ReportState } from '../models/report.model';

/** State-only signal store for the report detail view. Orchestration lives in the facade. */
@Service()
export class ReportStore {
  private readonly state = signal<ReportState>(INITIAL_REPORT_STATE);

  public readonly detail = computed(() => this.state().detail);
  public readonly error = computed(() => this.state().error);

  public update(patch: Partial<ReportState>): void {
    this.state.update((current) => ({ ...current, ...patch }));
  }
}
