import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
  ElementRef,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Page } from '@core/http/page';
import { toProblemDetails } from '@core/http/problem-details';
import { EmptyState } from '@shared/ui/empty-state/empty-state';
import { Announce } from '@shared/ui/live-region/announce';
import { LoadError } from '@shared/ui/load-error/load-error';
import { CountPill } from '@shared/ui/page-header/count-pill';
import { PageHeader } from '@shared/ui/page-header/page-header';
import { Pagination } from '@shared/ui/pagination/pagination';
import { Skeleton } from '@shared/ui/skeleton/skeleton';
import { PlatformOrderRow } from '../../components/platform-order-row/platform-order-row';
import { Announcer } from '@shared/ui/live-region/announcer';
import { Button } from '@shared/ui/button/button';
import { Chip } from '@shared/ui/chip/chip';
import { Subscription } from 'rxjs';
import { PlatformOrderApi } from '../../data-access/platform-order-api';
import {
  EMPTY_ORDER_GROUP,
  ORDER_GROUPS,
  OrderGroup,
  foundOrders,
  statusesOf,
} from '../../models/admin-filters';
import {
  PlatformOrder,
  countPlatformOrders,
  describePlatformOrderError,
} from '../../models/platform-order';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-platform-order-list-page',
  imports: [
    Announce,
    Button,
    Chip,
    CountPill,
    EmptyState,
    LoadError,
    PageHeader,
    Pagination,
    PlatformOrderRow,
    Skeleton,
  ],
  templateUrl: './platform-order-list-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlatformOrderListPage implements OnInit {
  private readonly orderApi = inject(PlatformOrderApi);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly header = viewChild(PageHeader);
  private readonly loadError = viewChild(LoadError);
  private readonly arrivedFromAnotherPage = Boolean(
    inject(Router).currentNavigation()?.previousNavigation,
  );
  private readonly announcer = inject(Announcer);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private requestedPage = 0;
  private request: Subscription | null = null;

  protected readonly placeholders = [1, 2, 3];
  protected readonly groups = ORDER_GROUPS;
  protected readonly shownGroup = signal<OrderGroup>('all');
  protected readonly emptyHeading = computed(() => EMPTY_ORDER_GROUP[this.shownGroup()]);
  protected readonly result = signal<Page<PlatformOrder> | null>(null);
  protected readonly loading = signal(true);
  protected readonly problem = signal<string | null>(null);
  protected readonly retrying = signal(false);
  protected readonly totalLabel = computed(() =>
    countPlatformOrders(this.result()?.totalItems ?? 0),
  );

  ngOnInit(): void {
    this.load(0, this.arrivedFromAnotherPage);
  }

  protected goTo(page: number): void {
    if (!this.loading()) {
      this.load(page, true);
    }
  }

  protected retry(): void {
    this.load(this.requestedPage, true, true);
  }

  protected showAll(): void {
    this.pickGroup('all');
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>('[data-group="all"]')?.focus(),
      { injector: this.injector },
    );
  }

  protected pickGroup(group: OrderGroup): void {
    if (group === this.shownGroup()) {
      return;
    }
    this.shownGroup.set(group);
    this.load(0, false, false, true);
  }

  private load(page: number, moveFocus: boolean, retrying = false, announce = false): void {
    this.requestedPage = page;
    this.retrying.set(retrying);
    this.loading.set(true);
    if (!retrying) {
      this.problem.set(null);
    }
    this.request?.unsubscribe();
    this.request = this.orderApi
      .list(page, PAGE_SIZE, statusesOf(this.shownGroup()))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          if (result.items.length === 0 && result.page > 0 && result.totalPages > 0) {
            this.load(result.totalPages - 1, moveFocus, retrying, announce);
            return;
          }
          this.result.set(result);
          this.problem.set(null);
          this.loading.set(false);
          this.retrying.set(false);
          if (announce) {
            this.announcer.announce(foundOrders(result.totalItems, this.shownGroup()));
          }
          if (moveFocus) {
            afterNextRender(() => this.header()?.focus(), { injector: this.injector });
          }
        },
        error: (error: unknown) => {
          this.problem.set(describePlatformOrderError(toProblemDetails(error)));
          this.loading.set(false);
          this.retrying.set(false);
          if (moveFocus) {
            afterNextRender(() => this.loadError()?.focus(), { injector: this.injector });
          }
        },
      });
  }
}
