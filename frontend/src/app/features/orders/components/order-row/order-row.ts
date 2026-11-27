import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  model,
  output,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { orderPath } from '@core/orders/order-paths';
import { SecondaryButton } from '@shared/ui/button/secondary-button';
import { ConfirmPanel } from '@shared/ui/confirm-panel/confirm-panel';
import { OrderStatusBadge } from '@shared/ui/order-status-badge/order-status-badge';
import { Spinner } from '@shared/ui/spinner/spinner';
import { formatDateTime } from '@shared/utils/format-date-time';
import { formatPrice } from '@shared/utils/format-price';
import { ORDER_STATUS_LABELS, OrderStatus } from '@shared/utils/order-status';
import { Order, itemsSummary } from '../../models/order';

export type OrderRowVariant = 'active' | 'past';

const STEP: Partial<Record<OrderStatus, number>> = {
  PLACED: 1,
  ACCEPTED: 2,
  IN_PREPARATION: 3,
  READY: 4,
};

@Component({
  selector: 'app-order-row',
  imports: [RouterLink, ConfirmPanel, OrderStatusBadge, SecondaryButton, Spinner],
  templateUrl: './order-row.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderRow {
  private readonly injector = inject(Injector);
  private readonly reorderButton = viewChild<ElementRef<HTMLButtonElement>>('reorderButton');

  readonly order = input.required<Order>();
  readonly variant = input<OrderRowVariant>('past');
  readonly working = input(false);
  readonly locked = input(false);
  readonly cartRestaurant = input<string | null>(null);
  readonly confirming = model(false);
  readonly reorder = output<boolean>();

  protected readonly segments = [1, 2, 3, 4, 5];
  protected readonly path = computed(() => orderPath(this.order().id));
  protected readonly label = computed(() => {
    const order = this.order();
    return `Pedido #${order.id} de ${order.restaurantName}, ${ORDER_STATUS_LABELS[order.status]}`;
  });
  protected readonly titleId = computed(() => `order-${this.order().id}-title`);
  protected readonly detailsId = computed(() => `order-${this.order().id}-details`);
  protected readonly confirmId = computed(() => `order-${this.order().id}-replace`);
  protected readonly initial = computed(() =>
    this.order().restaurantName.trim().charAt(0).toUpperCase(),
  );
  protected readonly ready = computed(() => this.order().status === 'READY');
  protected readonly step = computed(() => STEP[this.order().status] ?? 0);
  protected readonly placedAt = computed(() => formatDateTime(this.order().placedAt));
  protected readonly summary = computed(() => itemsSummary(this.order()));
  protected readonly total = computed(() => formatPrice(this.order().total));
  protected readonly replaceConsequence = computed(
    () =>
      `Se quitan los productos de ${this.cartRestaurant() ?? 'tu carrito'} y se agregan los de este pedido.`,
  );

  focusReorder(): void {
    this.reorderButton()?.nativeElement.focus();
  }

  protected ask(): void {
    if (this.working() || this.locked()) {
      return;
    }
    if (this.confirming()) {
      this.keep();
      return;
    }
    this.reorder.emit(false);
  }

  protected confirm(): void {
    this.confirming.set(false);
    this.reorder.emit(true);
    this.focusAfterRender();
  }

  protected keep(): void {
    if (!this.confirming()) {
      return;
    }
    this.confirming.set(false);
    this.focusAfterRender();
  }

  private focusAfterRender(): void {
    afterNextRender(() => this.focusReorder(), { injector: this.injector });
  }
}
