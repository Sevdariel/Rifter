import { Component, input } from '@angular/core';
import { Spinner } from '../spinner/spinner';
@Component({
  selector: 'rif-table',
  imports: [Spinner],
  templateUrl: './table.html',
  styleUrl: './table.scss',
  host: { '[attr.aria-busy]': 'state() === "loading" || null' },
})
export class Table {
  public readonly label = input.required<string>();
  public readonly state = input<'populated' | 'empty' | 'loading'>('populated');
  public readonly columns = input.required<number>();
  public readonly emptyTitle = input('No records yet');
  public readonly emptyDescription = input('');
  public readonly loadingLabel = input('Loading…');
}
