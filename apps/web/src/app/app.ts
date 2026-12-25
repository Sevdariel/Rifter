import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Navigation, NavigationItem } from '@rifter/ui';

import { AppConfig } from './features/config/services/app-config';

@Component({
  imports: [Navigation, NavigationItem, RouterLink, RouterLinkActive, RouterOutlet],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private readonly config = inject(AppConfig);
  protected readonly loginUrl = `${this.config.apiBaseUrl}/auth/rso/login`;
}
