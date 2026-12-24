import { Component, input } from '@angular/core';
import type { BadgeVariant } from './badge.model';
@Component({
  selector: 'rif-badge',
  templateUrl: './badge.html',
  styleUrl: './badge.scss',
  host: { '[attr.data-variant]': 'variant()' },
})
export class Badge {
  public readonly variant = input.required<BadgeVariant>();
  public readonly label = input('');
}
