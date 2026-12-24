import { Component, input } from '@angular/core';
@Component({
  selector: 'rif-spinner',
  templateUrl: './spinner.html',
  styleUrl: './spinner.scss',
  host: { '[attr.data-size]': 'size()', 'aria-hidden': 'true' },
})
export class Spinner {
  public readonly size = input<'sm' | 'md' | 'lg'>('md');
}
