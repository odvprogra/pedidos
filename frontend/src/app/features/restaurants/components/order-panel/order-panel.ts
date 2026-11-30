import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CART_PATH } from '@core/cart/cart-paths';
import { CartItem, lineSubtotal } from '@core/cart/cart';
import { Button } from '@shared/ui/button/button';
import { SecondaryButton } from '@shared/ui/button/secondary-button';
import { formatPrice } from '@shared/utils/format-price';

export type OrderPanelMode = 'customer' | 'staff';

const SHOWN_LINES = 6;

@Component({
  selector: 'app-order-panel',
  imports: [Button, RouterLink, SecondaryButton],
  templateUrl: './order-panel.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderPanel {
  readonly items = input.required<CartItem[]>();
  readonly total = input.required<number>();
  readonly address = input.required<string>();
  readonly mode = input<OrderPanelMode>('customer');
  readonly open = input(true);
  readonly otherRestaurant = input<string | null>(null);

  protected readonly cartPath = CART_PATH;
  protected readonly lines = computed(() =>
    this.items()
      .slice(0, SHOWN_LINES)
      .map((item) => ({
        id: item.productId,
        name: item.name,
        quantity: item.quantity,
        subtotal: formatPrice(lineSubtotal(item)),
      })),
  );
  protected readonly hiddenLines = computed(() => Math.max(0, this.items().length - SHOWN_LINES));
  protected readonly totalLabel = computed(() => formatPrice(this.total()));
}
