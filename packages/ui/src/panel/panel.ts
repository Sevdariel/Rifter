import { Component, ElementRef, inject, input } from '@angular/core';
@Component({
  selector: 'rif-panel,button[rifPanel],a[rifPanel]',
  templateUrl: './panel.html',
  styleUrl: './panel.scss',
})
export class Panel {
  public readonly title = input('');
  public readonly subtitle = input('');
  public readonly headingLevel = input<2 | 3>(2);
  protected readonly interactive = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement.matches('a, button');
}
