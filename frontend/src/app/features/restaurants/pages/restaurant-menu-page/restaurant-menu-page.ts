import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { canShop } from '@core/auth/account';
import { SessionStore } from '@core/auth/session-store';
import { CartStore } from '@core/cart/cart-store';
import { toProblemDetails } from '@core/http/problem-details';
import { BackLink } from '@shared/ui/back-link/back-link';
import { EmptyState } from '@shared/ui/empty-state/empty-state';
import { Button } from '@shared/ui/button/button';
import { Chip } from '@shared/ui/chip/chip';
import { SecondaryButton } from '@shared/ui/button/secondary-button';
import { ConfirmationSlot } from '@shared/ui/confirm-panel/confirmation-slot';
import { Announce } from '@shared/ui/live-region/announce';
import { LoadError } from '@shared/ui/load-error/load-error';
import { NotFound } from '@shared/ui/not-found/not-found';
import { Skeleton } from '@shared/ui/skeleton/skeleton';
import { describeUnits } from '@shared/utils/describe-units';
import { parseId } from '@shared/utils/parse-id';
import { Subscription, animationFrameScheduler, forkJoin, fromEvent, throttleTime } from 'rxjs';
import { CartSummary } from '../../components/cart-summary/cart-summary';
import { MenuItem } from '../../components/menu-item/menu-item';
import { OrderPanel } from '../../components/order-panel/order-panel';
import { RestaurantProfile } from '../../components/restaurant-profile/restaurant-profile';
import { RestaurantApi } from '../../data-access/restaurant-api';
import { activeSection } from '../../models/active-section';
import { Catalog, Product } from '../../models/catalog';
import { Restaurant } from '../../models/restaurant';
import { isRestaurantMissing } from '../../models/restaurant-error';

type PageState =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'failed'; message: string }
  | { status: 'ready'; restaurant: Restaurant; catalog: Catalog };

const MENU_TITLE = 'Menú | Pedidos';
const CATEGORY_TOP_OFFSET = 136;
const JUMP_SETTLE_MS = 700;
const MISSING_TITLE = 'Restaurante no encontrado | Pedidos';

@Component({
  selector: 'app-restaurant-menu-page',
  imports: [
    RouterLink,
    Announce,
    BackLink,
    Button,
    CartSummary,
    Chip,
    EmptyState,
    LoadError,
    MenuItem,
    NotFound,
    OrderPanel,
    RestaurantProfile,
    SecondaryButton,
    Skeleton,
  ],
  templateUrl: './restaurant-menu-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RestaurantMenuPage {
  private readonly restaurantApi = inject(RestaurantApi);
  private readonly cart = inject(CartStore);
  private readonly session = inject(SessionStore);
  private readonly title = inject(Title);
  private readonly injector = inject(Injector);
  private readonly profile = viewChild(RestaurantProfile);
  private readonly notFound = viewChild(NotFound);
  private readonly loadError = viewChild(LoadError);
  private readonly chipRail = viewChild<ElementRef<HTMLElement>>('chipRail');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly arrivedFromAnotherPage = Boolean(
    inject(Router).currentNavigation()?.previousNavigation,
  );
  private request: Subscription | null = null;
  private jumping: ReturnType<typeof setTimeout> | null = null;
  private loads = 0;

  readonly id = input.required<string>();

  protected readonly placeholders = [1, 2];
  protected readonly state = signal<PageState>({ status: 'loading' });
  protected readonly announcement = signal('');
  protected readonly retrying = signal(false);
  protected readonly confirmation = new ConfirmationSlot();
  protected readonly activeCategory = signal<number | null>(null);
  protected readonly canOrder = computed(() => canShop(this.session.account()));
  protected readonly otherRestaurant = computed(() => {
    const inCart = this.cart.restaurant();
    const shown = this.shownRestaurant();
    return inCart && shown && inCart.id !== shown.id ? inCart.name : null;
  });
  protected readonly cartHere = computed(() => {
    const shown = this.shownRestaurant();
    if (!this.canOrder() || !shown || this.cart.restaurant()?.id !== shown.id) {
      return null;
    }
    return { units: this.cart.count(), subtotal: this.cart.subtotal() };
  });

  protected readonly panelItems = computed(() => (this.cartHere() ? this.cart.items() : []));
  protected readonly panelTotal = computed(() => this.cartHere()?.subtotal ?? 0);

  private readonly shownRestaurant = computed(() => {
    const state = this.state();
    return state.status === 'ready' ? state.restaurant : null;
  });

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => this.load(id, this.loads > 0 || this.arrivedFromAnotherPage));
    });
    inject(DestroyRef).onDestroy(() => {
      this.request?.unsubscribe();
      if (this.jumping !== null) {
        clearTimeout(this.jumping);
      }
    });
    if (typeof window !== 'undefined') {
      fromEvent(window, 'scroll', { passive: true })
        .pipe(
          throttleTime(0, animationFrameScheduler, { leading: true, trailing: true }),
          takeUntilDestroyed(),
        )
        .subscribe(() => this.followScroll());
    }
    effect(() => {
      const active = this.activeCategory();
      untracked(() => this.revealChip(active));
    });
  }

  protected goTo(categoryId: number): void {
    const title = this.host.nativeElement.querySelector<HTMLElement>(`#category-${categoryId}`);
    if (!title) {
      return;
    }
    this.activeCategory.set(categoryId);
    this.holdScrollSpy();
    title.scrollIntoView?.({ behavior: this.motion(), block: 'start' });
    title.focus({ preventScroll: true });
  }

  protected setQuantity(product: Product, quantity: number): void {
    this.cart.setQuantity(product.id, quantity);
    this.announcement.set(
      `${product.name}: ${quantity === 1 ? '1 unidad' : `${quantity} unidades`}. Tienes ${describeUnits(this.cart.count())} en el carrito.`,
    );
  }

  protected remove(product: Product): void {
    this.cart.remove(product.id);
    const left = this.cart.count();
    this.announcement.set(
      left === 0
        ? `Quitaste ${product.name}. Tu carrito quedó vacío.`
        : `Quitaste ${product.name} del carrito. Tienes ${describeUnits(left)}.`,
    );
  }

  protected retry(): void {
    this.load(this.id(), true, true);
  }

  protected quantityOf(product: Product): number {
    return this.cart.quantityOf(product.id);
  }

  protected add(restaurant: Restaurant, product: Product): void {
    if (this.cart.add(restaurant, product) === 'added') {
      this.announceAdded(product);
    }
  }

  protected replace(restaurant: Restaurant, product: Product): void {
    const previous = this.cart.restaurant()?.name;
    this.cart.replaceWith(restaurant, product);
    this.announcement.set(
      `Vaciaste el carrito de ${previous} y agregaste ${product.name}. Tienes ${describeUnits(this.cart.count())}.`,
    );
  }

  private holdScrollSpy(): void {
    if (this.jumping !== null) {
      clearTimeout(this.jumping);
    }
    this.jumping = setTimeout(() => (this.jumping = null), JUMP_SETTLE_MS);
  }

  private followScroll(): void {
    const state = this.state();
    if (state.status !== 'ready' || state.catalog.categories.length < 2 || this.jumping !== null) {
      return;
    }
    const categories = state.catalog.categories;
    const page = document.documentElement;
    if (window.innerHeight + window.scrollY >= page.scrollHeight - 2) {
      this.activeCategory.set(categories[categories.length - 1].id);
      return;
    }
    const tops = categories.map(
      (category) =>
        this.host.nativeElement.querySelector(`#category-${category.id}`)?.getBoundingClientRect()
          .top ?? Number.POSITIVE_INFINITY,
    );
    this.activeCategory.set(categories[activeSection(tops, CATEGORY_TOP_OFFSET)].id);
  }

  private revealChip(categoryId: number | null): void {
    const rail = this.chipRail()?.nativeElement;
    const chip = rail?.querySelector<HTMLElement>(`[data-chip="${categoryId}"]`);
    if (rail && chip && typeof rail.scrollTo === 'function') {
      rail.scrollTo({ left: chip.offsetLeft - rail.offsetLeft - 16, behavior: this.motion() });
    }
  }

  private motion(): ScrollBehavior {
    return typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'smooth'
      : 'auto';
  }

  private announceAdded(product: Product): void {
    this.announcement.set(
      `Agregaste ${product.name} al carrito. Tienes ${describeUnits(this.cart.count())}.`,
    );
  }

  private load(idText: string, moveFocus: boolean, retrying = false): void {
    this.loads += 1;
    this.retrying.set(retrying);
    this.request?.unsubscribe();
    this.confirmation.close();
    const id = parseId(idText);
    if (id === null) {
      this.show({ status: 'missing' }, moveFocus);
      return;
    }
    if (!retrying) {
      this.state.set({ status: 'loading' });
    }
    this.request = forkJoin({
      restaurant: this.restaurantApi.get(id),
      catalog: this.restaurantApi.catalog(id),
    }).subscribe({
      next: ({ restaurant, catalog }) =>
        this.show({ status: 'ready', restaurant, catalog }, moveFocus),
      error: (error: unknown) => {
        const problem = toProblemDetails(error);
        this.show(
          isRestaurantMissing(problem)
            ? { status: 'missing' }
            : { status: 'failed', message: problem.detail },
          moveFocus,
        );
      },
    });
  }

  private show(state: PageState, moveFocus: boolean): void {
    this.state.set(state);
    this.activeCategory.set(
      state.status === 'ready' ? (state.catalog.categories[0]?.id ?? null) : null,
    );
    this.retrying.set(false);
    this.title.setTitle(this.titleOf(state));
    if (moveFocus) {
      afterNextRender(() => this.focus(state), { injector: this.injector });
    }
  }

  private titleOf(state: PageState): string {
    if (state.status === 'ready') {
      return `${state.restaurant.name} | Pedidos`;
    }
    return state.status === 'missing' ? MISSING_TITLE : MENU_TITLE;
  }

  private focus(state: PageState): void {
    if (state.status === 'ready') {
      this.profile()?.focus();
    } else if (state.status === 'missing') {
      this.notFound()?.focus();
    } else {
      this.loadError()?.focus();
    }
  }
}
