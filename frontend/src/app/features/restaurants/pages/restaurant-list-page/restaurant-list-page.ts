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
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { ActivatedRoute, Router } from '@angular/router';
import { Page } from '@core/http/page';
import { toProblemDetails } from '@core/http/problem-details';
import { Button } from '@shared/ui/button/button';
import { Chip } from '@shared/ui/chip/chip';
import { ToggleChip } from '@shared/ui/chip/toggle-chip';
import { EmptyState } from '@shared/ui/empty-state/empty-state';
import { Announce } from '@shared/ui/live-region/announce';
import { Announcer } from '@shared/ui/live-region/announcer';
import { LoadError } from '@shared/ui/load-error/load-error';
import { CountPill } from '@shared/ui/page-header/count-pill';
import { PageHeader } from '@shared/ui/page-header/page-header';
import { Pagination } from '@shared/ui/pagination/pagination';
import { SearchField } from '@shared/ui/search-field/search-field';
import { Skeleton } from '@shared/ui/skeleton/skeleton';
import {
  RESTAURANT_CATEGORIES,
  RESTAURANT_CATEGORY_LABELS,
  RestaurantCategory,
} from '@shared/utils/restaurant-category';
import { RestaurantTile } from '../../components/restaurant-tile/restaurant-tile';
import { RestaurantApi } from '../../data-access/restaurant-api';
import { Restaurant, countRestaurants } from '../../models/restaurant';
import {
  NO_FILTERS,
  RestaurantFilters,
  SEARCH_LIMIT,
  filtersFromUrl,
  filtersToUrl,
  foundMessage,
  isFiltering,
  onlyOpenFilter,
  sameFilters,
} from '../../models/restaurant-filters';

const PAGE_SIZE = 12;

@Component({
  selector: 'app-restaurant-list-page',
  imports: [
    Announce,
    CountPill,
    EmptyState,
    LoadError,
    PageHeader,
    Pagination,
    RestaurantTile,
    Button,
    Chip,
    SearchField,
    ToggleChip,
    Skeleton,
  ],
  templateUrl: './restaurant-list-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RestaurantListPage implements OnInit {
  private readonly restaurantApi = inject(RestaurantApi);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly announcer = inject(Announcer);
  private readonly header = viewChild(PageHeader);
  private readonly searchField = viewChild(SearchField);
  private readonly loadError = viewChild(LoadError);
  private readonly arrivedFromAnotherPage = Boolean(
    inject(Router).currentNavigation()?.previousNavigation,
  );
  private requestedPage = 0;

  protected readonly placeholders = [1, 2, 3, 4, 5, 6];
  protected readonly result = signal<Page<Restaurant> | null>(null);
  protected readonly loading = signal(true);
  protected readonly problem = signal<string | null>(null);
  protected readonly retrying = signal(false);
  protected readonly totalLabel = computed(() => countRestaurants(this.result()?.totalItems ?? 0));
  protected readonly searchLimit = SEARCH_LIMIT;
  protected readonly categories = RESTAURANT_CATEGORIES.map((value) => ({
    value,
    label: RESTAURANT_CATEGORY_LABELS[value],
  }));
  protected readonly filters = signal<RestaurantFilters>(
    filtersFromUrl(this.route.snapshot.queryParamMap),
  );
  protected readonly filtering = computed(() => isFiltering(this.filters()));
  protected readonly onlyOpen = computed(() => onlyOpenFilter(this.filters()));
  protected readonly groups = computed(() => {
    const items = this.result()?.items ?? [];
    return {
      open: items.filter((restaurant) => restaurant.open),
      closed: items.filter((restaurant) => !restaurant.open),
    };
  });

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const fromUrl = filtersFromUrl(params);
      if (!sameFilters(fromUrl, this.filters())) {
        this.searchField()?.reset();
        this.filters.set(fromUrl);
        this.load(0, false);
      }
    });
  }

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

  protected search(text: string): void {
    this.apply({ ...this.filters(), text });
  }

  protected toggleOpen(): void {
    this.apply({ ...this.filters(), onlyOpen: !this.filters().onlyOpen });
  }

  protected pick(category: RestaurantCategory | null): void {
    this.apply({ ...this.filters(), category });
  }

  protected clearFilters(): void {
    this.searchField()?.reset();
    this.apply(NO_FILTERS);
    afterNextRender(() => this.searchField()?.focus(), { injector: this.injector });
  }

  private apply(next: RestaurantFilters): void {
    if (sameFilters(this.filters(), next)) {
      return;
    }
    this.filters.set(next);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: filtersToUrl(next),
      replaceUrl: true,
      scroll: 'manual',
    });
    this.load(0, false, false, true);
  }

  private request: Subscription | null = null;

  private load(page: number, moveFocus: boolean, retrying = false, announce = false): void {
    this.requestedPage = page;
    this.retrying.set(retrying);
    this.loading.set(true);
    if (!retrying) {
      this.problem.set(null);
    }
    this.request?.unsubscribe();
    this.request = this.restaurantApi
      .list(page, PAGE_SIZE, this.filters())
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
            this.announcer.announce(foundMessage(result.totalItems));
          }
          if (moveFocus) {
            this.focusHeading();
          }
        },
        error: (error: unknown) => {
          this.problem.set(toProblemDetails(error).detail);
          this.loading.set(false);
          this.retrying.set(false);
          if (moveFocus) {
            this.focusRetry();
          }
        },
      });
  }

  private focusHeading(): void {
    afterNextRender(() => this.header()?.focus(), { injector: this.injector });
  }

  private focusRetry(): void {
    afterNextRender(() => this.loadError()?.focus(), { injector: this.injector });
  }
}
