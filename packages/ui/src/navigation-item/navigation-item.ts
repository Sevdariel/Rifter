import { Component, input } from '@angular/core';
@Component({
  selector: 'a[rifNavigationItem]',
  templateUrl: './navigation-item.html',
  styleUrl: './navigation-item.scss',
  host: { '[attr.aria-current]': 'current() ? "page" : null' },
})
export class NavigationItem {
  public readonly label = input.required<string>();
  public readonly current = input(false);
}
