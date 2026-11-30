import { OrderStatus } from '@shared/utils/order-status';
import { RejectionReason } from '@shared/utils/rejection-reason';

export interface OrderItem {
  productId: number;
  productName: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
}

export interface Order {
  id: number;
  restaurantId: number;
  restaurantName: string;
  restaurantAddress: string;
  customerName: string;
  customerPhone: string | null;
  note: string | null;
  status: OrderStatus;
  rejectionReason: RejectionReason | null;
  total: number;
  placedAt: string;
  updatedAt: string;
  items: OrderItem[];
}

export type OrderFilter = 'active' | 'finished';

export const ORDER_FILTERS: Record<OrderFilter, { label: string; statuses: OrderStatus[] }> = {
  active: { label: 'En curso', statuses: ['PLACED', 'ACCEPTED', 'IN_PREPARATION', 'READY'] },
  finished: { label: 'Terminados', statuses: ['PICKED_UP', 'REJECTED', 'CANCELLED'] },
};

export type OrderAction = 'reject' | 'accept' | 'start-preparing' | 'mark-ready' | 'mark-picked-up';

const ACTIONS: Record<OrderStatus, OrderAction[]> = {
  PLACED: ['reject', 'accept'],
  ACCEPTED: ['start-preparing'],
  IN_PREPARATION: ['mark-ready'],
  READY: ['mark-picked-up'],
  PICKED_UP: [],
  REJECTED: [],
  CANCELLED: [],
};

export function actionsFor(order: Order): OrderAction[] {
  return ACTIONS[order.status];
}

interface ActionCopy {
  label: string;
  working: string;
  done: (id: number) => string;
}

const COPY: Record<OrderAction, ActionCopy> = {
  accept: {
    label: 'Aceptar',
    working: 'Aceptando…',
    done: (id) => `Aceptaste el pedido #${id}.`,
  },
  reject: {
    label: 'Rechazar',
    working: 'Rechazando…',
    done: (id) => `Rechazaste el pedido #${id}.`,
  },
  'start-preparing': {
    label: 'Empezar a preparar',
    working: 'Empezando…',
    done: (id) => `Empezaste a preparar el pedido #${id}.`,
  },
  'mark-ready': {
    label: 'Marcar listo',
    working: 'Marcando listo…',
    done: (id) => `El pedido #${id} está listo para retirar.`,
  },
  'mark-picked-up': {
    label: 'Entregar',
    working: 'Entregando…',
    done: (id) => `Entregaste el pedido #${id}.`,
  },
};

export function copyFor(action: OrderAction): ActionCopy {
  return COPY[action];
}

export function emptyCopyFor(filter: OrderFilter): { heading: string; message: string } {
  return filter === 'active'
    ? {
        heading: 'No tienes pedidos en curso',
        message:
          'Los pedidos nuevos aparecen aquí apenas llegan, con un sonido para que no se te pasen.',
      }
    : {
        heading: 'Todavía no hay pedidos terminados',
        message: 'Aquí quedan los pedidos completados, rechazados y cancelados.',
      };
}

export function countOrdersIn(filter: OrderFilter, total: number): string {
  const orders = total === 1 ? '1 pedido' : `${total} pedidos`;
  return filter === 'active'
    ? `${orders} en curso`
    : `${orders} ${total === 1 ? 'terminado' : 'terminados'}`;
}

export interface BoardColumn {
  status: OrderStatus;
  heading: string;
  tab: string;
  empty: string;
  orders: Order[];
}

const NOTHING_YET = 'Ninguno por ahora';

const BOARD_COLUMNS: Omit<BoardColumn, 'orders'>[] = [
  {
    status: 'PLACED',
    heading: 'Pendientes',
    tab: 'Pendientes',
    empty: 'Sin pedidos por aceptar. Te avisamos con un sonido cuando llegue uno.',
  },
  { status: 'ACCEPTED', heading: 'Aceptados', tab: 'Aceptados', empty: NOTHING_YET },
  { status: 'IN_PREPARATION', heading: 'En preparación', tab: 'Preparando', empty: NOTHING_YET },
  { status: 'READY', heading: 'Listos', tab: 'Listos', empty: NOTHING_YET },
];

function oldestFirst(first: Order, second: Order): number {
  return first.placedAt.localeCompare(second.placedAt) || first.id - second.id;
}

export function boardOf(orders: Order[]): BoardColumn[] {
  return BOARD_COLUMNS.map((column) => ({
    ...column,
    orders: orders.filter((order) => order.status === column.status).sort(oldestFirst),
  }));
}

export function newOrderMessage(id: number, pending: number): string {
  const count = pending === 1 ? 'Tienes 1 pendiente.' : `Tienes ${pending} pendientes.`;
  return `Nuevo pedido #${id}. ${count}`;
}

export function cancelledByCustomerMessage(id: number): string {
  return `El cliente canceló el pedido #${id}.`;
}

export function newOrdersMessage(ids: number[], pending: number): string {
  if (ids.length === 1) {
    return newOrderMessage(ids[0], pending);
  }
  const count = pending === 1 ? 'Tienes 1 pendiente.' : `Tienes ${pending} pendientes.`;
  return `Llegaron ${ids.length} pedidos nuevos. ${count}`;
}

export type WaitTone = 'calm' | 'late' | 'overdue';

const MINUTE_MS = 60_000;
const LATE_AFTER_MINUTES = 10;
const OVERDUE_AFTER_MINUTES = 20;

export function minutesSince(instant: string, now: number): number {
  return Math.max(0, Math.floor((now - Date.parse(instant)) / MINUTE_MS));
}

export function waitLabel(minutes: number): string {
  if (minutes < 1) {
    return 'Recién';
  }
  if (minutes < 60) {
    return `hace ${minutes} min`;
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `hace ${hours} h` : `hace ${hours} h ${rest} min`;
}

export function waitTone(minutes: number, status: OrderStatus): WaitTone {
  if (status === 'READY' || minutes < LATE_AFTER_MINUTES) {
    return 'calm';
  }
  return minutes < OVERDUE_AFTER_MINUTES ? 'late' : 'overdue';
}

export function unitsOf(order: Order): number {
  return order.items.reduce((units, item) => units + item.quantity, 0);
}

export function itemsSummary(order: Order): string {
  return order.items.map((item) => `${item.quantity} × ${item.productName}`).join(', ');
}

export interface DaySummary {
  completed: number;
  rejected: number;
  cancelled: number;
  sales: number;
  coversWholeDay: boolean;
}

function dayOf(instant: string | number, timeZone?: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(instant));
}

export function todaySummary(
  page: { items: Order[]; totalPages: number },
  now: number,
  timeZone?: string,
): DaySummary {
  const today = dayOf(now, timeZone);
  const finishedToday = page.items.filter((order) => dayOf(order.updatedAt, timeZone) === today);
  const count = (status: OrderStatus) =>
    finishedToday.filter((order) => order.status === status).length;
  const salesInCents = finishedToday
    .filter((order) => order.status === 'PICKED_UP')
    .reduce((sum, order) => sum + Math.round(order.total * 100), 0);
  const pageIsOnlyToday = finishedToday.length === page.items.length;
  return {
    completed: count('PICKED_UP'),
    rejected: count('REJECTED'),
    cancelled: count('CANCELLED'),
    sales: salesInCents / 100,
    coversWholeDay: !(pageIsOnlyToday && page.totalPages > 1),
  };
}
