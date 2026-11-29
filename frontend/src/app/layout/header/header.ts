import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { ROLE_LABELS, Role, canShop } from '@core/auth/account';
import {
  ACCOUNT_PATH,
  ADMIN_PATH,
  LOG_IN_PATH,
  MY_RESTAURANT_PATH,
  REGISTER_PATH,
} from '@core/auth/auth-paths';
import { SessionStore } from '@core/auth/session-store';
import { CART_PATH } from '@core/cart/cart-paths';
import { CartStore } from '@core/cart/cart-store';
import { ORDERS_PATH } from '@core/orders/order-paths';
import { PendingOrders } from '@core/orders/pending-orders';
import { Announcer } from '@shared/ui/live-region/announcer';
import { countBadge, describePending } from '@shared/utils/count-badge';
import { describeUnits } from '@shared/utils/describe-units';
import { filter, map } from 'rxjs';

interface RoleLink {
  path: string;
  label: string;
  hiddenDetail: string | null;
  icon: 'panel' | 'store' | 'receipt';
}

const ROLE_LINKS: Record<Role, RoleLink> = {
  ADMIN: { path: ADMIN_PATH, label: 'Panel', hiddenDetail: 'de administración', icon: 'panel' },
  OWNER: { path: MY_RESTAURANT_PATH, label: 'Mi restaurante', hiddenDetail: null, icon: 'store' },
  CUSTOMER: { path: ORDERS_PATH, label: 'Mis pedidos', hiddenDetail: null, icon: 'receipt' },
};

@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './header.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Header {
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly cart = inject(CartStore);
  private readonly pendingOrders = inject(PendingOrders);
  private readonly announcer = inject(Announcer);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected readonly accountPath = ACCOUNT_PATH;
  protected readonly logInPath = LOG_IN_PATH;
  protected readonly registerPath = REGISTER_PATH;
  protected readonly cartPath = CART_PATH;
  protected readonly ownerOrdersPath = `${MY_RESTAURANT_PATH}/pedidos`;
  protected readonly status = this.session.status;
  protected readonly account = this.session.account;
  protected readonly showsCart = computed(
    () => this.status() !== 'loading' && canShop(this.account()),
  );
  protected readonly cartCount = this.cart.count;
  protected readonly cartBadge = computed(() => countBadge(this.cartCount()));
  protected readonly cartLabel = computed(() =>
    this.cartCount() > 0 ? `Carrito, ${describeUnits(this.cartCount())}` : 'Carrito',
  );
  protected readonly roleLink = computed(() => {
    const account = this.account();
    return account ? ROLE_LINKS[account.role] : null;
  });
  protected readonly roleLinkCurrent = computed(() => {
    const link = this.roleLink();
    const url = this.url().split(/[?#]/)[0];
    if (!link || this.onOwnerOrders(url)) {
      return false;
    }
    return url === link.path || url.startsWith(`${link.path}/`);
  });
  protected readonly firstName = computed(() => this.account()?.name.trim().split(/\s+/)[0] ?? '');
  protected readonly initial = computed(() => this.firstName().charAt(0).toUpperCase());
  protected readonly roleLabel = computed(() => {
    const account = this.account();
    return account ? ROLE_LABELS[account.role] : '';
  });
  protected readonly isOwner = computed(() => this.account()?.role === 'OWNER');
  protected readonly pendingBadge = computed(() => countBadge(this.pendingOrders.count()));
  protected readonly pendingLabel = computed(() => {
    const count = this.pendingOrders.count();
    return count ? `Pedidos, ${describePending(count)}` : 'Pedidos';
  });
  protected readonly loggingOut = signal(false);
  protected readonly logOutFailed = signal(false);
  private lastPending: number | null = null;

  constructor() {
    effect(() => {
      if (this.isOwner()) {
        this.pendingOrders.watch();
      } else {
        this.pendingOrders.stop();
      }
    });
    effect(() => {
      const count = this.pendingOrders.count();
      untracked(() => this.announceNewPending(count));
    });
  }

  private onOwnerOrders(url: string): boolean {
    return url === this.ownerOrdersPath || url.startsWith(`${this.ownerOrdersPath}/`);
  }

  private announceNewPending(count: number | null): void {
    const previous = this.lastPending;
    this.lastPending = count;
    if (count === null || previous === null || count <= previous) {
      return;
    }
    if (!this.onOwnerOrders(this.url().split(/[?#]/)[0])) {
      const arrived = count - previous;
      const news = arrived === 1 ? 'Nuevo pedido.' : `Llegaron ${arrived} pedidos nuevos.`;
      this.announcer.announce(`${news} Tienes ${describePending(count)}.`);
    }
  }

  protected logOut(): void {
    if (this.loggingOut()) {
      return;
    }
    this.loggingOut.set(true);
    this.logOutFailed.set(false);
    this.session.logOut().subscribe({
      next: () => {
        this.loggingOut.set(false);
        this.router.navigateByUrl('/');
      },
      error: () => {
        this.loggingOut.set(false);
        this.logOutFailed.set(true);
      },
    });
  }
}
