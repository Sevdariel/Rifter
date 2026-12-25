import { Component, computed, inject, NgZone, resource, signal } from '@angular/core';
import { Button, Panel } from '@rifter/ui';

import type { DesktopUpdateDownloadEvent, DesktopUpdateInstallState } from '../../desktop/models/desktop.model';
import { DesktopBridge } from '../../desktop/services/desktop-bridge';

@Component({
  selector: 'app-update-panel',
  imports: [Button, Panel],
  templateUrl: './update-panel.html',
  styleUrl: './update-panel.scss',
})
export class UpdatePanel {
  private readonly desktopBridge = inject(DesktopBridge);
  private readonly zone = inject(NgZone);
  protected readonly available = this.desktopBridge.available;
  protected readonly update = resource({
    params: () => (this.available ? true : undefined),
    loader: () => this.desktopBridge.checkDesktopUpdate(),
  });
  protected readonly installState = signal<DesktopUpdateInstallState>('idle');
  protected readonly downloadedBytes = signal(0);
  protected readonly totalBytes = signal<number | null>(null);
  protected readonly progressPercent = computed(() => {
    const total = this.totalBytes();
    if (!total) {
      return null;
    }
    return Math.min(100, Math.floor((this.downloadedBytes() / total) * 100));
  });

  protected checkAgain(): void {
    this.installState.set('idle');
    void this.update.reload();
  }

  protected installUpdate(): void {
    void this.runInstall();
  }

  private async runInstall(): Promise<void> {
    if (!this.update.value() || this.installState() === 'installing') {
      return;
    }
    this.installState.set('installing');
    this.downloadedBytes.set(0);
    this.totalBytes.set(null);
    try {
      await this.desktopBridge.installDesktopUpdate((event) => {
        this.zone.run(() => this.handleDownloadEvent(event));
      });
      this.installState.set('installed');
    } catch {
      this.installState.set('failed');
    }
  }

  private handleDownloadEvent(event: DesktopUpdateDownloadEvent): void {
    if (event.event === 'Started') {
      this.totalBytes.set(event.data.contentLength);
      return;
    }
    if (event.event === 'Progress') {
      this.downloadedBytes.update((downloaded) => downloaded + event.data.chunkLength);
    }
  }
}
