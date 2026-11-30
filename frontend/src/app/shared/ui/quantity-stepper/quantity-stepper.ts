import {
  ChangeDetectionStrategy,
  booleanAttribute,
  Component,
  ElementRef,
  computed,
  input,
  output,
  viewChild,
} from '@angular/core';

@Component({
  selector: 'app-quantity-stepper',
  templateUrl: './quantity-stepper.html',
  host: { class: 'inline-flex' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuantityStepper {
  private readonly increaseButton =
    viewChild.required<ElementRef<HTMLButtonElement>>('increaseButton');
  private readonly decreaseButton =
    viewChild.required<ElementRef<HTMLButtonElement>>('decreaseButton');

  readonly name = input.required<string>();
  readonly quantity = input.required<number>();
  readonly max = input(99);
  readonly locked = input(false);
  readonly removable = input(false, { transform: booleanAttribute });
  readonly quantityChange = output<number>();
  readonly removed = output();

  protected readonly atMinimum = computed(() => this.quantity() <= 1);
  protected readonly atMaximum = computed(() => this.quantity() >= this.max());
  protected readonly removes = computed(() => this.removable() && this.atMinimum());

  focusIncrease(): void {
    this.increaseButton().nativeElement.focus();
  }

  focusDecrease(): void {
    this.decreaseButton().nativeElement.focus();
  }

  protected decrease(event: MouseEvent): void {
    if (this.locked() || (this.removes() && event.detail > 1)) {
      return;
    }
    if (this.removes()) {
      this.removed.emit();
    } else if (!this.atMinimum()) {
      this.quantityChange.emit(this.quantity() - 1);
    }
  }

  protected increase(): void {
    if (!this.locked() && !this.atMaximum()) {
      this.quantityChange.emit(this.quantity() + 1);
    }
  }
}
