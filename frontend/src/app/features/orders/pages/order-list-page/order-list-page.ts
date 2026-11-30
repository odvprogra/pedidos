import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { CART_PATH } from '@core/cart/cart-paths';
import { CartStore } from '@core/cart/cart-store';
import { Page } from '@core/http/page';
import { toProblemDetails } from '@core/http/problem-details';
import { ServerEvents } from '@core/live/server-events';
import { Button } from '@shared/ui/button/button';
import { ConfirmationSlot } from '@shared/ui/confirm-panel/confirmation-slot';
import { EmptyState } from '@shared/ui/empty-state/empty-state';
import { Announce } from '@shared/ui/live-region/announce';
import { Announcer } from '@shared/ui/live-region/announcer';
import { LiveStatus } from '@shared/ui/live-status/live-status';
import { LoadError } from '@shared/ui/load-error/load-error';
import { CountPill } from '@shared/ui/page-header/count-pill';
import { PageHeader } from '@shared/ui/page-header/page-header';
import { Pagination } from '@shared/ui/pagination/pagination';
import { Skeleton } from '@shared/ui/skeleton/skeleton';
import { NoticeSlot } from '@shared/ui/sticky-notice/notice-slot';
import { StickyNotice } from '@shared/ui/sticky-notice/sticky-notice';
import { OrderChange } from '@shared/utils/order-status';
import { Subscription, forkJoin, merge } from 'rxjs';
import { OrderRow } from '../../components/order-row/order-row';
import { MenuApi } from '../../data-access/menu-api';
import { OrderApi } from '../../data-access/order-api';
import {
  MenuRestaurant,
  Order,
  countOrders,
  listNames,
  liveChangeMessage,
  reorderPlan,
  splitOrders,
} from '../../models/order';
import { describeOrderError } from '../../models/order-error';

const PAGE_SIZE = 10;

@Component({
  selector: 'app-order-list-page',
  imports: [
    RouterLink,
    Announce,
    Button,
    CountPill,
    EmptyState,
    LiveStatus,
    LoadError,
    OrderRow,
    PageHeader,
    Pagination,
    Skeleton,
    StickyNotice,
  ],
  templateUrl: './order-list-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderListPage implements OnInit {
  private readonly orderApi = inject(OrderApi);
  private readonly menuApi = inject(MenuApi);
  private readonly cart = inject(CartStore);
  private readonly router = inject(Router);
  private readonly announcer = inject(Announcer);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly header = viewChild(PageHeader);
  private readonly loadError = viewChild(LoadError);
  private readonly orderList = viewChild<ElementRef<HTMLElement>>('orderList');
  private readonly arrivedFromAnotherPage = Boolean(
    inject(Router).currentNavigation()?.previousNavigation,
  );
  private requestedPage = 0;
  private quietRequest: Subscription | null = null;
  private stale = false;

  protected readonly live = inject(ServerEvents).follow<OrderChange>(
    this.orderApi.eventsUrl,
    'order',
  );
  protected readonly placeholders = [1, 2, 3];
  protected readonly result = signal<Page<Order> | null>(null);
  protected readonly loading = signal(true);
  protected readonly problem = signal<string | null>(null);
  protected readonly retrying = signal(false);
  protected readonly totalLabel = computed(() => countOrders(this.result()?.totalItems ?? 0));
  protected readonly sections = computed(() => splitOrders(this.result()?.items ?? []));
  protected readonly reordering = signal<number | null>(null);
  protected readonly cartRestaurant = computed(() => this.cart.restaurant()?.name ?? null);
  protected readonly notice = new NoticeSlot();
  protected readonly partialReorder = signal(false);
  protected readonly cartPath = CART_PATH;
  protected readonly confirmation = new ConfirmationSlot();

  constructor() {
    this.live.messages$.pipe(takeUntilDestroyed()).subscribe((change) => this.hear(change));
    merge(this.live.reconnected$, this.live.refused$)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.reloadQuietly(null));
    this.destroyRef.onDestroy(() => this.quietRequest?.unsubscribe());
  }

  ngOnInit(): void {
    this.load(0, this.arrivedFromAnotherPage);
  }

  protected goTo(page: number): void {
    if (!this.loading()) {
      this.load(page, true);
    }
  }

  protected reorder(order: Order, confirmed: boolean): void {
    if (this.reordering() !== null) {
      return;
    }
    if (!confirmed && this.cart.count() > 0) {
      this.confirmation.set(order.id, true);
      return;
    }
    this.confirmation.close();
    this.notice.clear();
    this.partialReorder.set(false);
    this.reordering.set(order.id);
    forkJoin({
      restaurant: this.menuApi.restaurant(order.restaurantId),
      menu: this.menuApi.menu(order.restaurantId),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ restaurant, menu }) => {
          this.reordering.set(null);
          if (!restaurant.open) {
            this.notice.show(
              'warning',
              `${restaurant.name} no recibe pedidos ahora. Prueba más tarde.`,
            );
            return;
          }
          const plan = reorderPlan(order, menu);
          if (plan.lines.length === 0) {
            this.notice.show(
              'warning',
              `Ninguno de los productos del pedido #${order.id} está disponible ahora.`,
            );
            return;
          }
          this.fillCart(restaurant, plan.lines);
          if (plan.missing.length === 0) {
            this.router.navigateByUrl(CART_PATH);
            return;
          }
          this.partialReorder.set(true);
          const missing = listNames(plan.missing);
          const verb =
            plan.missing.length === 1 ? 'ya no está disponible' : 'ya no están disponibles';
          this.notice.show('warning', `Agregamos lo demás a tu carrito. ${missing} ${verb}.`);
        },
        error: (error: unknown) => {
          this.reordering.set(null);
          const problem = toProblemDetails(error);
          this.notice.show(
            'danger',
            problem.status === 404
              ? `${order.restaurantName} ya no está disponible.`
              : problem.detail,
          );
        },
      });
  }

  protected retry(): void {
    this.load(this.requestedPage, true, true);
  }

  private hear(change: OrderChange): void {
    if (this.loading()) {
      this.stale = true;
      return;
    }
    const result = this.result();
    if (!result) {
      return;
    }
    const shown = result.items.find((order) => order.id === change.orderId);
    if (shown ? shown.status !== change.status : result.page === 0) {
      this.reloadQuietly(change);
    }
  }

  private reloadQuietly(change: OrderChange | null): void {
    if (this.loading()) {
      this.stale = true;
      return;
    }
    if (this.problem() !== null) {
      return;
    }
    this.stale = false;
    const focusWasInList = this.focusIsInList();
    this.quietRequest?.unsubscribe();
    this.quietRequest = this.orderApi.list(this.requestedPage, PAGE_SIZE).subscribe({
      next: (result) => {
        if (this.loading()) {
          return;
        }
        this.result.set(result);
        if (focusWasInList) {
          afterNextRender(
            () => {
              if (!this.focusIsInList()) {
                this.header()?.focus();
              }
            },
            { injector: this.injector },
          );
        }
        const changed = change && result.items.find((order) => order.id === change.orderId);
        if (changed) {
          this.announcer.announce(liveChangeMessage(changed));
        }
      },
      error: () => (this.stale = true),
    });
  }

  private load(page: number, moveFocus: boolean, retrying = false): void {
    this.quietRequest?.unsubscribe();
    this.requestedPage = page;
    this.stale = false;
    this.retrying.set(retrying);
    this.loading.set(true);
    if (!retrying) {
      this.problem.set(null);
    }
    this.orderApi
      .list(page, PAGE_SIZE)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          if (result.items.length === 0 && result.page > 0 && result.totalPages > 0) {
            this.load(result.totalPages - 1, moveFocus, retrying);
            return;
          }
          this.result.set(result);
          this.problem.set(null);
          this.loading.set(false);
          this.retrying.set(false);
          if (moveFocus) {
            this.focusHeading();
          }
          if (this.stale) {
            this.reloadQuietly(null);
          }
        },
        error: (error: unknown) => {
          this.problem.set(describeOrderError(toProblemDetails(error)));
          this.loading.set(false);
          this.retrying.set(false);
          if (moveFocus) {
            this.focusRetry();
          }
        },
      });
  }

  private fillCart(
    restaurant: MenuRestaurant,
    lines: { product: { id: number; name: string; price: number }; quantity: number }[],
  ): void {
    const place = { id: restaurant.id, name: restaurant.name, address: restaurant.address };
    lines.forEach((line, index) => {
      if (index === 0) {
        this.cart.replaceWith(place, line.product);
      } else {
        this.cart.add(place, line.product);
      }
      this.cart.setQuantity(line.product.id, line.quantity);
    });
  }

  private focusIsInList(): boolean {
    const list = this.orderList()?.nativeElement;
    return Boolean(list && document.activeElement && list.contains(document.activeElement));
  }

  private focusHeading(): void {
    afterNextRender(() => this.header()?.focus(), { injector: this.injector });
  }

  private focusRetry(): void {
    afterNextRender(() => this.loadError()?.focus(), { injector: this.injector });
  }
}
