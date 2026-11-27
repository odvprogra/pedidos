import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  viewChild,
} from '@angular/core';
import { CartItem, MAX_QUANTITY, lineSubtotal } from '@core/cart/cart';
import { QuantityStepper } from '@shared/ui/quantity-stepper/quantity-stepper';
import { formatPrice } from '@shared/utils/format-price';

@Component({
  selector: 'app-cart-line',
  imports: [QuantityStepper],
  templateUrl: './cart-line.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CartLine {
  private readonly stepper = viewChild.required(QuantityStepper);

  readonly item = input.required<CartItem>();
  readonly locked = input(false);
  readonly quantityChange = output<number>();
  readonly removed = output();

  protected readonly maxQuantity = MAX_QUANTITY;
  protected readonly nameId = computed(() => `cart-line-${this.item().productId}-name`);
  protected readonly unitPrice = computed(() => formatPrice(this.item().price));
  protected readonly subtotal = computed(() => formatPrice(lineSubtotal(this.item())));

  focusStepper(): void {
    this.stepper().focusIncrease();
  }

  protected changeQuantity(quantity: number): void {
    if (!this.locked()) {
      this.quantityChange.emit(quantity);
    }
  }

  protected remove(): void {
    if (!this.locked()) {
      this.removed.emit();
    }
  }
}
