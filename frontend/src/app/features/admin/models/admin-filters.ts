import { Role } from '@core/auth/account';
import { OrderStatus } from '@shared/utils/order-status';

export const ADMIN_SEARCH_LIMIT = 60;

export interface AccountFilters {
  text: string;
  role: Role | null;
  onlySuspended: boolean;
}

export type RestaurantStateFilter = 'OPEN' | 'CLOSED' | 'SUSPENDED';

export interface RestaurantFilters {
  text: string;
  state: RestaurantStateFilter | null;
}

export type OrderGroup = 'all' | 'active' | 'finished';

export const NO_ACCOUNT_FILTERS: AccountFilters = { text: '', role: null, onlySuspended: false };
export const NO_RESTAURANT_FILTERS: RestaurantFilters = { text: '', state: null };

export const ROLE_FILTERS: { value: Role; label: string }[] = [
  { value: 'CUSTOMER', label: 'Clientes' },
  { value: 'OWNER', label: 'Dueños' },
  { value: 'ADMIN', label: 'Administradores' },
];

export const STATE_FILTERS: { value: RestaurantStateFilter; label: string }[] = [
  { value: 'OPEN', label: 'Abiertos' },
  { value: 'CLOSED', label: 'Cerrados' },
  { value: 'SUSPENDED', label: 'Suspendidos' },
];

export const ORDER_GROUPS: { value: OrderGroup; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'active', label: 'En curso' },
  { value: 'finished', label: 'Terminados' },
];

const GROUP_STATUSES: Record<OrderGroup, OrderStatus[]> = {
  all: [],
  active: ['PLACED', 'ACCEPTED', 'IN_PREPARATION', 'READY'],
  finished: ['PICKED_UP', 'REJECTED', 'CANCELLED'],
};

export function accountParams(filters: AccountFilters): Record<string, string> {
  const params: Record<string, string> = {};
  if (filters.text.trim()) {
    params['q'] = filters.text.trim();
  }
  if (filters.role) {
    params['role'] = filters.role;
  }
  if (filters.onlySuspended) {
    params['suspended'] = 'true';
  }
  return params;
}

export function restaurantParams(filters: RestaurantFilters): Record<string, string> {
  const params: Record<string, string> = {};
  if (filters.text.trim()) {
    params['q'] = filters.text.trim();
  }
  if (filters.state) {
    params['state'] = filters.state;
  }
  return params;
}

export function statusesOf(group: OrderGroup): OrderStatus[] {
  return GROUP_STATUSES[group];
}

export function filteringAccounts(filters: AccountFilters): boolean {
  return Object.keys(accountParams(filters)).length > 0;
}

export function filteringRestaurants(filters: RestaurantFilters): boolean {
  return Object.keys(restaurantParams(filters)).length > 0;
}

export function foundAccounts(total: number): string {
  if (total === 0) {
    return 'No encontramos cuentas con esos filtros.';
  }
  return total === 1 ? 'Encontramos 1 cuenta.' : `Encontramos ${total} cuentas.`;
}

export function foundRestaurants(total: number): string {
  if (total === 0) {
    return 'No encontramos restaurantes con esos filtros.';
  }
  return total === 1 ? 'Encontramos 1 restaurante.' : `Encontramos ${total} restaurantes.`;
}

export const EMPTY_ORDER_GROUP: Record<OrderGroup, string> = {
  all: 'Todavía no hay pedidos',
  active: 'No hay pedidos en curso',
  finished: 'No hay pedidos terminados',
};

export function foundOrders(total: number, group: OrderGroup = 'all'): string {
  if (total === 0) {
    return `${EMPTY_ORDER_GROUP[group]}.`;
  }
  return total === 1 ? 'Encontramos 1 pedido.' : `Encontramos ${total} pedidos.`;
}
