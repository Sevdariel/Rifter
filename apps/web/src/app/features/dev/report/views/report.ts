import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { formatGameTime } from '../../../time/helpers/game-time';
import { ReportFacade } from '../facades/report.facade';

/** Dev-only report detail: metadata strip, summary, moments table, raw JSON. */
@Component({
  selector: 'app-report',
  imports: [RouterLink],
  templateUrl: './report.html',
  styleUrl: './report.scss',
})
export class Report {
  protected readonly facade = inject(ReportFacade);

  /** Bound from the route param via withComponentInputBinding — display only. */
  public readonly matchId = input.required<string>();

  protected readonly moments = computed(() => {
    const detail = this.facade.detail();
    if (!detail) {
      return [];
    }
    const topIndex = detail.report.topPriority;
    return detail.report.moments.map((moment, index) => ({
      ...moment,
      index,
      isTop: index === topIndex,
      range: `${formatGameTime(moment.t_start)} – ${formatGameTime(moment.t_end)}`,
    }));
  });

  protected readonly rawJson = computed(() => {
    const detail = this.facade.detail();
    return detail ? JSON.stringify(detail.report, null, 2) : '';
  });
}
