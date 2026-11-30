import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  viewChild,
  afterNextRender,
  Injector,
  signal,
} from '@angular/core';
import { EmptyState } from '@shared/ui/empty-state/empty-state';
import { Announce } from '@shared/ui/live-region/announce';
import { LoadError } from '@shared/ui/load-error/load-error';
import { CountPill } from '@shared/ui/page-header/count-pill';
import { PageHeader } from '@shared/ui/page-header/page-header';
import { Pagination } from '@shared/ui/pagination/pagination';
import { Skeleton } from '@shared/ui/skeleton/skeleton';
import { StickyNotice } from '@shared/ui/sticky-notice/sticky-notice';
import { RestaurantRow } from '../../components/restaurant-row/restaurant-row';
import { ModerationList } from '../../data-access/moderation-list';
import { Button } from '@shared/ui/button/button';
import { Chip } from '@shared/ui/chip/chip';
import { SearchField } from '@shared/ui/search-field/search-field';
import { RestaurantApi } from '../../data-access/restaurant-api';
import {
  ADMIN_SEARCH_LIMIT,
  NO_RESTAURANT_FILTERS,
  RestaurantFilters,
  RestaurantStateFilter,
  STATE_FILTERS,
  filteringRestaurants,
  foundRestaurants,
} from '../../models/admin-filters';
import { copyFor } from '../../models/restaurant-action';
import { describeRestaurantError } from '../../models/restaurant-error';
import { RestaurantSummary } from '../../models/restaurant-summary';

@Component({
  selector: 'app-restaurant-list-page',
  imports: [
    Button,
    Chip,
    SearchField,
    Announce,
    CountPill,
    EmptyState,
    LoadError,
    PageHeader,
    Pagination,
    RestaurantRow,
    Skeleton,
    StickyNotice,
  ],
  templateUrl: './restaurant-list-page.html',
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RestaurantListPage implements OnInit {
  private readonly restaurantApi = inject(RestaurantApi);
  private readonly header = viewChild(PageHeader);
  private readonly loadError = viewChild(LoadError);
  private readonly searchField = viewChild(SearchField);
  private readonly injector = inject(Injector);

  protected readonly placeholders = [1, 2, 3, 4, 5];
  protected readonly states = STATE_FILTERS;
  protected readonly searchLimit = ADMIN_SEARCH_LIMIT;
  protected readonly filters = signal<RestaurantFilters>(NO_RESTAURANT_FILTERS);
  protected readonly filtering = computed(() => filteringRestaurants(this.filters()));
  protected readonly list = new ModerationList<RestaurantSummary>({
    list: (page, size) => this.restaurantApi.list(page, size, this.filters()),
    found: foundRestaurants,
    apply: (action, restaurant) => this.restaurantApi.apply(action, restaurant.id),
    copyFor,
    describeError: describeRestaurantError,
    heading: () => this.header(),
    loadError: () => this.loadError(),
  });
  protected readonly totalLabel = computed(() => {
    const total = this.list.result()?.totalItems ?? 0;
    return total === 1 ? '1 restaurante' : `${total} restaurantes`;
  });

  ngOnInit(): void {
    this.list.start();
  }

  protected search(text: string): void {
    this.update({ ...this.filters(), text });
  }

  protected pickState(state: RestaurantStateFilter | null): void {
    this.update({ ...this.filters(), state });
  }

  protected clearFilters(): void {
    this.searchField()?.reset();
    this.update(NO_RESTAURANT_FILTERS);
    afterNextRender(() => this.searchField()?.focus(), { injector: this.injector });
  }

  private update(next: RestaurantFilters): void {
    const current = this.filters();
    if (current.text.trim() === next.text.trim() && current.state === next.state) {
      return;
    }
    this.filters.set(next);
    this.list.refine();
  }
}
