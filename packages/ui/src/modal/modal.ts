import { Component, ElementRef, input, output, viewChild } from '@angular/core';
@Component({ selector: 'rif-modal', templateUrl: './modal.html', styleUrl: './modal.scss' })
export class Modal {
  public readonly title = input.required<string>();
  public readonly titleId = input.required<string>();
  public readonly dismissible = input(true);
  public readonly closed = output<void>();
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  public open(): void {
    const element = this.dialog().nativeElement;
    if (!element.open) element.showModal();
  }
  public close(): void {
    this.dialog().nativeElement.close();
  }
  protected onCancel(event: Event): void {
    if (!this.dismissible()) event.preventDefault();
  }
}
