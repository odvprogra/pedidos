import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { OrderStatusBadge } from '@shared/ui/order-status-badge/order-status-badge';
import { formatDateTime } from '@shared/utils/format-date-time';
import { formatPrice } from '@shared/utils/format-price';
import { Order, itemsSummary } from '../../models/order';

@Component({
  selector: 'app-finished-order-row',
  imports: [OrderStatusBadge],
  templateUrl: './finished-order-row.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FinishedOrderRow {
  readonly order = input.required<Order>();

  protected readonly headingId = computed(() => `finished-order-${this.order().id}`);
  protected readonly placedAt = computed(() => formatDateTime(this.order().placedAt));
  protected readonly items = computed(() => itemsSummary(this.order()));
  protected readonly total = computed(() => formatPrice(this.order().total));
}
