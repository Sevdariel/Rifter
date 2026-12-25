import { Component, effect, inject, resource, signal } from '@angular/core';
import { Button, Input, Panel } from '@rifter/ui';

import { DesktopBridge } from '../../desktop/services/desktop-bridge';

@Component({
  selector: 'app-settings-panel',
  imports: [Button, Input, Panel],
  templateUrl: './settings-panel.html',
  styleUrl: './settings-panel.scss',
})
export class SettingsPanel {
  private readonly desktopBridge = inject(DesktopBridge);
  protected readonly available = this.desktopBridge.available;
  protected readonly settings = resource({
    params: () => (this.available ? true : undefined),
    loader: () => this.desktopBridge.desktopSettings(),
  });
  protected readonly apiBaseUrl = signal('');
  protected readonly apiToken = signal('');
  protected readonly saving = signal(false);
  protected readonly actionError = signal('');
  private initializedBaseUrl = false;

  public constructor() {
    effect(() => {
      if (!this.settings.hasValue()) {
        return;
      }
      const settings = this.settings.value();
      if (settings && !this.initializedBaseUrl) {
        this.apiBaseUrl.set(settings.apiBaseUrl ?? '');
        this.initializedBaseUrl = true;
      }
    });
  }

  protected async setRecording(event: Event): Promise<void> {
    const enabled = (event.target as HTMLInputElement).checked;
    await this.run(() => this.desktopBridge.setRecordingEnabled(enabled));
  }

  protected async setSync(event: Event): Promise<void> {
    const enabled = (event.target as HTMLInputElement).checked;
    await this.run(() => this.desktopBridge.setSyncEnabled(enabled));
  }

  protected async configureUpload(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const baseUrl = this.apiBaseUrl().trim();
    const token = this.apiToken();
    if (!baseUrl || token.length < 16) {
      this.actionError.set('Enter a valid API URL and a token of at least 16 characters.');
      return;
    }
    await this.run(async () => {
      await this.desktopBridge.configureUpload(baseUrl, token);
      this.apiToken.set('');
    });
  }

  protected async clearUpload(): Promise<void> {
    await this.run(() => this.desktopBridge.clearUpload());
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.saving.set(true);
    this.actionError.set('');
    try {
      await action();
      await this.settings.reload();
    } catch {
      this.actionError.set('The desktop runtime could not save these settings.');
    } finally {
      this.saving.set(false);
    }
  }
}
