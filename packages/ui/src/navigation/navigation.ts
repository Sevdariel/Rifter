import { Component, input } from '@angular/core';
@Component({ selector: 'rif-navigation', templateUrl: './navigation.html', styleUrl: './navigation.scss' })
export class Navigation {
  public readonly brand = input('Rifter');
  public readonly label = input('Main navigation');
}
