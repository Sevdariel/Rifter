import { booleanAttribute, Component, input } from '@angular/core';
import { Spinner } from '../spinner/spinner';
@Component({
  selector: 'button[rifButton], a[rifButton]',
  imports: [Spinner],
  templateUrl: './button.html',
  styleUrl: './button.scss',
  host: {
    '[attr.data-variant]': 'variant()',
    '[attr.data-size]': 'size()',
    '[attr.disabled]': 'disabled() || loading() ? "" : null',
    '[attr.aria-busy]': 'loading() || null',
    '[attr.aria-disabled]': 'disabled() || loading() || null',
    '(click)': 'preventDisabledLink($event)',
  },
})
export class Button {
  public readonly variant = input<'primary' | 'secondary' | 'ghost' | 'destructive'>('secondary');
  public readonly size = input<'sm' | 'md'>('md');
  public readonly disabled = input(false, { transform: booleanAttribute });
  public readonly loading = input(false, { transform: booleanAttribute });
  protected preventDisabledLink(event: Event): void {
    if (this.disabled() || this.loading()) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }
}
