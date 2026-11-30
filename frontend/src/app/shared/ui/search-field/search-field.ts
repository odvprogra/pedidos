import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  viewChild,
} from '@angular/core';

export const SEARCH_DELAY_MS = 300;

@Component({
  selector: 'app-search-field',
  templateUrl: './search-field.html',
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SearchField {
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  private timer: ReturnType<typeof setTimeout> | null = null;

  readonly fieldId = input.required<string>();
  readonly label = input.required<string>();
  readonly placeholder = input('');
  readonly value = input('');
  readonly maxLength = input(60);
  readonly searched = output<string>();

  protected readonly text = linkedSignal(() => this.value());

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopWaiting());
  }

  focus(): void {
    this.field().nativeElement.focus();
  }

  reset(): void {
    this.stopWaiting();
    this.text.set('');
  }

  protected typed(event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    this.text.set(text);
    this.stopWaiting();
    this.timer = setTimeout(() => {
      this.timer = null;
      this.searched.emit(text);
    }, SEARCH_DELAY_MS);
  }

  protected clear(): void {
    this.stopWaiting();
    this.text.set('');
    this.searched.emit('');
    this.focus();
  }

  private stopWaiting(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
