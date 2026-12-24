import { Component, input, output } from '@angular/core';
import { Button } from '../button/button';
@Component({
  selector: 'rif-toast',
  imports: [Button],
  templateUrl: './toast.html',
  styleUrl: './toast.scss',
  host: { '[attr.data-tone]': 'tone()' },
})
export class Toast {
  public readonly tone = input<'info' | 'success' | 'error'>('info');
  public readonly title = input.required<string>();
  public readonly message = input.required<string>();
  public readonly dismissLabel = input.required<string>();
  public readonly retryLabel = input('');
  public readonly retryText = input('Retry');
  public readonly retrying = input(false);
  public readonly dismissed = output<void>();
  public readonly retried = output<void>();
}
