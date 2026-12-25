import { Service, computed, signal } from '@angular/core';

import { INITIAL_MATCH_LIST_STATE } from '../consts/match-list.const';
import type { MatchListState } from '../models/match-list.model';

/** State-only signal store for the match list view. Orchestration lives in the facade. */
@Service()
export class MatchListStore {
  private readonly state = signal<MatchListState>(INITIAL_MATCH_LIST_STATE);

  public readonly matches = computed(() => this.state().matches);
  public readonly reports = computed(() => this.state().reports);
  public readonly jobs = computed(() => this.state().jobs);
  public readonly syncStatus = computed(() => this.state().syncStatus);
  public readonly busy = computed(() => this.state().busy);
  public readonly error = computed(() => this.state().error);
  public readonly errorStatus = computed(() => this.state().errorStatus);

  public update(patch: Partial<MatchListState>): void {
    this.state.update((current) => ({ ...current, ...patch }));
  }
}
