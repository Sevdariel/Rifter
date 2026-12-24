import { Component, booleanAttribute, input, model } from '@angular/core';

import type { SelectOption } from './select.model';

let nextSelectId = 0;

@Component({ selector: 'rif-select', templateUrl: './select.html', styleUrl: './select.scss' })
export class Select {
  public readonly label = input.required<string>();
  public readonly options = input.required<readonly SelectOption[]>();
  public readonly placeholder = input('');
  public readonly error = input('');
  public readonly disabled = input(false, { transform: booleanAttribute });
  public readonly value = model('');
  protected readonly controlId = `rif-select-${nextSelectId++}`;
}
