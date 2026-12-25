import { Component, booleanAttribute, input, model } from '@angular/core';

let nextInputId = 0;

@Component({ selector: 'rif-input', templateUrl: './input.html', styleUrl: './input.scss' })
export class Input {
  public readonly label = input.required<string>();
  public readonly type = input<'text' | 'search' | 'url' | 'password'>('text');
  public readonly placeholder = input('');
  public readonly error = input('');
  public readonly disabled = input(false, { transform: booleanAttribute });
  public readonly value = model('');
  protected readonly controlId = `rif-input-${nextInputId++}`;
}
