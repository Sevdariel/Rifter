import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import {
  Badge,
  Button,
  Input,
  Modal,
  Navigation,
  NavigationItem,
  Panel,
  Select,
  Spinner,
  Table,
  Toast,
} from './public-api';

@Component({
  imports: [Badge, Button, Input, Modal, Navigation, NavigationItem, Panel, Select, Spinner, Table, Toast],
  template: `
    <button id="action" rifButton [variant]="variant()" [loading]="loading()" (click)="clicks()">Analyze</button>
    @for (variant of badges; track variant) {
      <rif-badge [variant]="variant" />
    }
    <rif-navigation><a rifNavigationItem href="#matches" [current]="true" label="Matches"></a></rif-navigation>
    <rif-input
      label="Search"
      type="search"
      placeholder="Match ID"
      [error]="error()"
      [disabled]="loading()"
      [(value)]="search"
    />
    <rif-input label="Other search" />
    <rif-select
      label="Queue"
      [options]="queueOptions()"
      placeholder="Any"
      [disabled]="loading()"
      [error]="error()"
      [(value)]="queue"
    />
    <rif-table label="Matches" [state]="state()" [columns]="1">
      <thead>
        <tr>
          <th>Match</th>
        </tr>
      </thead>
      @if (state() === 'populated') {
        <tbody>
          <tr data-selected="true">
            <td>EUW1_1</td>
          </tr>
        </tbody>
      }
    </rif-table>
    <rif-panel title="Coaching" subtitle="00:10 – 00:20" [headingLevel]="3">Static panel</rif-panel>
    <button id="open" rifPanel (click)="modal.open()">Open details</button>
    <rif-modal #modal title="Match details" titleId="match-details" [dismissible]="false" (closed)="closed()">
      Match context
      <div rifModalActions><button id="close" (click)="modal.close()">Close</button></div>
    </rif-modal>
    <rif-spinner id="large" size="lg" />
    <rif-toast
      [tone]="tone()"
      title="Notice"
      message="Analysis status"
      retryLabel="Retry analysis"
      dismissLabel="Dismiss notice"
      [retrying]="loading()"
      (retried)="retried()"
      (dismissed)="dismissed()"
    />
  `,
})
class Specimen {
  public readonly variant = signal<'primary' | 'secondary' | 'ghost' | 'destructive'>('primary');
  public readonly loading = signal(false);
  public readonly search = signal('');
  public readonly queue = signal('');
  public readonly queueOptions = signal([{ value: '420', label: 'Ranked Solo' }]);
  public readonly error = signal('Enter a match.');
  public readonly state = signal<'populated' | 'loading' | 'empty'>('populated');
  public readonly tone = signal<'info' | 'success' | 'error'>('info');
  public readonly badges = ['basic', 'full', 'queued', 'running', 'succeeded', 'failed', 'win', 'loss', 'top'] as const;
  public readonly clicks = vi.fn();
  public readonly closed = vi.fn();
  public readonly retried = vi.fn();
  public readonly dismissed = vi.fn();
}

function setup() {
  const fixture = TestBed.createComponent(Specimen);
  fixture.detectChanges();
  return { fixture, host: fixture.nativeElement as HTMLElement, specimen: fixture.componentInstance };
}

describe('Rifter components', () => {
  it('renders button variants and prevents activation during loading', () => {
    const { fixture, host, specimen } = setup();
    const action = host.querySelector<HTMLButtonElement>('#action')!;
    for (const variant of ['primary', 'secondary', 'ghost', 'destructive'] as const) {
      specimen.variant.set(variant);
      fixture.detectChanges();
      expect(action.dataset['variant']).toBe(variant);
    }
    action.click();
    specimen.loading.set(true);
    fixture.detectChanges();
    action.click();
    expect(specimen.clicks).toHaveBeenCalledTimes(1);
    expect(action.disabled).toBe(true);
    expect(action.querySelector('rif-spinner')?.getAttribute('data-size')).toBe('sm');
  });

  it('renders every read-only badge, current nav, labelled fields and spinner', () => {
    const { host, specimen } = setup();
    expect(Array.from(host.querySelectorAll('rif-badge'), (badge) => badge.textContent.trim())).toEqual(
      specimen.badges,
    );
    expect(host.querySelector('nav a')?.getAttribute('aria-current')).toBe('page');
    expect(host.querySelector('nav a')?.textContent.trim()).toBe('Matches');
    const fields = host.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select');
    expect(new Set(Array.from(fields, ({ id }) => id)).size).toBe(3);
    const [search, , queue] = fields;
    expect(search?.labels?.[0]?.textContent).toBe('Search');
    expect(queue?.labels?.[0]?.textContent).toBe('Queue');
    for (const field of [search, queue]) {
      expect(field?.getAttribute('aria-invalid')).toBe('true');
      expect(host.querySelector('#' + field?.getAttribute('aria-describedby'))?.textContent).toBe('Enter a match.');
    }
    expect(host.querySelector('#large')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('syncs field values in both directions and clears validation and selection', () => {
    const { fixture, host, specimen } = setup();
    const search = host.querySelector<HTMLInputElement>('input[type=search]')!;
    const queue = host.querySelector<HTMLSelectElement>('select')!;
    expect(search.placeholder).toBe('Match ID');
    expect(queue.value).toBe('');
    expect(queue.selectedOptions[0]?.textContent).toBe('Any');

    specimen.search.set('EUW1_1');
    specimen.queue.set('430');
    specimen.queueOptions.update((options) => [...options, { value: '430', label: 'Normal Blind' }]);
    specimen.error.set('');
    fixture.detectChanges();
    expect(search.value).toBe('EUW1_1');
    expect(queue.value).toBe('430');
    expect(queue.hasAttribute('aria-invalid')).toBe(false);
    expect(search.hasAttribute('aria-describedby')).toBe(false);

    search.value = '';
    search.dispatchEvent(new Event('input'));
    queue.value = '';
    queue.dispatchEvent(new Event('change'));
    expect(specimen.search()).toBe('');
    expect(specimen.queue()).toBe('');

    specimen.loading.set(true);
    specimen.queueOptions.set([]);
    fixture.detectChanges();
    expect(search.disabled).toBe(true);
    expect(queue.disabled).toBe(true);
    expect(queue.options).toHaveLength(1);
  });

  it('renders optional panel headings and subtitles separately from the body', () => {
    const { host } = setup();
    expect(host.querySelector('rif-panel h3')?.textContent).toBe('Coaching');
    expect(host.querySelector('rif-panel .panel-subtitle')?.textContent).toBe('00:10 – 00:20');
    expect(host.querySelector('rif-panel')?.textContent).toContain('Static panel');
    expect(host.querySelector('button[rifPanel] .panel-header')).toBeNull();
  });

  it('renders populated, loading and empty table states', () => {
    const { fixture, host, specimen } = setup();
    expect(host.querySelector('table tbody')?.textContent).toContain('EUW1_1');
    specimen.state.set('loading');
    fixture.detectChanges();
    expect(host.querySelector('table [role="status"]')?.textContent).toContain('Loading');
    specimen.state.set('empty');
    fixture.detectChanges();
    expect(host.querySelector('table tbody')?.textContent).toContain('No records yet');
    expect(host.querySelector('table')?.textContent).not.toContain('EUW1_1');
  });

  it('opens the content dialog from the interactive panel and closes it explicitly', () => {
    const { host, specimen } = setup();
    const dialog = host.querySelector('dialog')!;
    const open = vi.fn(() => {
      dialog.open = true;
    });
    const close = vi.fn(() => {
      dialog.open = false;
      dialog.dispatchEvent(new Event('close'));
    });
    Object.assign(dialog, { showModal: open, close });
    host.querySelector<HTMLButtonElement>('#open')!.click();
    expect(open).toHaveBeenCalledOnce();
    expect(dialog.getAttribute('aria-labelledby')).toBe('match-details');
    expect(dialog.dispatchEvent(new Event('cancel', { cancelable: true }))).toBe(false);
    host.querySelector<HTMLButtonElement>('#close')!.click();
    expect(dialog.open).toBe(false);
    expect(specimen.closed).toHaveBeenCalledOnce();
  });

  it('offers retry only for errors and emits retry and dismiss', () => {
    const { fixture, host, specimen } = setup();
    const retry = () => host.querySelector<HTMLButtonElement>('[aria-label="Retry analysis"]');
    expect(host.querySelector('rif-toast [role="status"]')).not.toBeNull();
    expect(retry()).toBeNull();
    specimen.tone.set('success');
    fixture.detectChanges();
    expect(host.querySelector('rif-toast')?.getAttribute('data-tone')).toBe('success');
    specimen.tone.set('error');
    fixture.detectChanges();
    expect(host.querySelector('rif-toast [role="alert"]')).not.toBeNull();
    retry()?.click();
    expect(specimen.retried).toHaveBeenCalledOnce();
    specimen.loading.set(true);
    fixture.detectChanges();
    expect(retry()?.disabled).toBe(true);
    host.querySelector<HTMLButtonElement>('[aria-label="Dismiss notice"]')!.click();
    expect(specimen.dismissed).toHaveBeenCalledOnce();
  });
});
