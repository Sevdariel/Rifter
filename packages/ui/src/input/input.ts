import { Component, input } from '@angular/core';
@Component({ selector: 'rif-input', templateUrl: './input.html', styleUrl: './input.scss' })
export class Input {
  public readonly label = input.required<string>();
  public readonly controlId = input.required<string>();
  public readonly error = input('');
}
