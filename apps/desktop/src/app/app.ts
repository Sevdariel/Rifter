import { Component, inject, resource } from '@angular/core';
import { Panel } from '@rifter/ui';

import { DesktopBridge } from './features/desktop/services/desktop-bridge';

@Component({
  selector: 'app-root',
  imports: [Panel],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly desktopBridge = inject(DesktopBridge);
  protected readonly available = this.desktopBridge.available;
  protected readonly desktopStatus = resource({
    params: () => (this.available ? true : undefined),
    loader: async () => {
      const [health, info] = await Promise.all([this.desktopBridge.healthCheck(), this.desktopBridge.appInfo()]);
      return { health, info };
    },
  });
}
