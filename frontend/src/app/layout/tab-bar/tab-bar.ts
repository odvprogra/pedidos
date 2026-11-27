import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Role } from '@core/auth/account';
import { ACCOUNT_PATH, ADMIN_PATH, LOG_IN_PATH, MY_RESTAURANT_PATH } from '@core/auth/auth-paths';
import { SessionStore } from '@core/auth/session-store';
import { CART_PATH } from '@core/cart/cart-paths';
import { CartStore } from '@core/cart/cart-store';
import { ORDERS_PATH } from '@core/orders/order-paths';
import { PendingOrders } from '@core/orders/pending-orders';

export type TabIcon =
  | 'restaurants'
  | 'cart'
  | 'log-in'
  | 'receipt'
  | 'account'
  | 'bell'
  | 'menu'
  | 'store'
  | 'accounts';

type Counter = 'cart' | 'pending';

interface Tab {
  path: string;
  label: string;
  icon: TabIcon;
  exact: boolean;
  counter?: Counter;
}

const RESTAURANTS: Tab = {
  path: '/restaurantes',
  label: 'Restaurantes',
  icon: 'restaurants',
  exact: false,
};
const CART: Tab = { path: CART_PATH, label: 'Carrito', icon: 'cart', exact: true, counter: 'cart' };
const ACCOUNT: Tab = { path: ACCOUNT_PATH, label: 'Cuenta', icon: 'account', exact: true };

const GUEST_TABS: Tab[] = [
  RESTAURANTS,
  CART,
  { path: LOG_IN_PATH, label: 'Ingresar', icon: 'log-in', exact: true },
];

const ROLE_TABS: Record<Role, Tab[]> = {
  CUSTOMER: [
    RESTAURANTS,
    CART,
    { path: ORDERS_PATH, label: 'Mis pedidos', icon: 'receipt', exact: false },
    ACCOUNT,
  ],
  OWNER: [
    {
      path: `${MY_RESTAURANT_PATH}/pedidos`,
      label: 'Pedidos',
      icon: 'bell',
      exact: true,
      counter: 'pending',
    },
    { path: `${MY_RESTAURANT_PATH}/menu`, label: 'Menú', icon: 'menu', exact: true },
    { path: MY_RESTAURANT_PATH, label: 'Mi restaurante', icon: 'store', exact: true },
    ACCOUNT,
  ],
  ADMIN: [
    { path: ADMIN_PATH, label: 'Cuentas', icon: 'accounts', exact: true },
    { path: `${ADMIN_PATH}/restaurantes`, label: 'Restaurantes', icon: 'store', exact: true },
    { path: `${ADMIN_PATH}/pedidos`, label: 'Pedidos', icon: 'receipt', exact: true },
    ACCOUNT,
  ],
};

function badgeOf(count: number | null): string | null {
  if (!count) {
    return null;
  }
  return count > 99 ? '99+' : String(count);
}

@Component({
  selector: 'app-tab-bar',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './tab-bar.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TabBar {
  private readonly session = inject(SessionStore);
  private readonly cart = inject(CartStore);
  private readonly pendingOrders = inject(PendingOrders);

  protected readonly tabs = computed(() => {
    if (this.session.status() === 'loading') {
      return [];
    }
    const account = this.session.account();
    return account ? ROLE_TABS[account.role] : GUEST_TABS;
  });

  protected badge(tab: Tab): string | null {
    if (tab.counter === 'cart') {
      return badgeOf(this.cart.count());
    }
    return tab.counter === 'pending' ? badgeOf(this.pendingOrders.count()) : null;
  }

  protected hiddenDetail(tab: Tab): string {
    if (tab.counter === 'cart') {
      const count = this.cart.count();
      return count === 0 ? '' : count === 1 ? ', 1 producto' : `, ${count} productos`;
    }
    if (tab.counter === 'pending') {
      const count = this.pendingOrders.count() ?? 0;
      return count === 0 ? '' : count === 1 ? ', 1 pendiente' : `, ${count} pendientes`;
    }
    return '';
  }
}
