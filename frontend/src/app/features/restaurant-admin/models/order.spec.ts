import { OrderStatus } from '@shared/utils/order-status';
import {
  Order,
  itemsSummary,
  minutesSince,
  todaySummary,
  unitsOf,
  waitLabel,
  waitTone,
} from './order';

const LA_PAZ = 'America/La_Paz';

function order(
  id: number,
  status: OrderStatus,
  updatedAt = '2026-11-26T18:00:00Z',
  total = 90,
): Order {
  return {
    id,
    restaurantId: 4,
    restaurantName: 'La Casona',
    restaurantAddress: 'Calle Sucre 245',
    customerName: 'Ana Rojas',
    customerPhone: '71234567',
    note: null,
    status,
    rejectionReason: null,
    total,
    placedAt: updatedAt,
    updatedAt,
    items: [
      { productId: 10, productName: 'Silpancho', unitPrice: 40, quantity: 2, subtotal: 80 },
      { productId: 11, productName: 'Somó', unitPrice: 5, quantity: 1, subtotal: 5 },
    ],
  };
}

describe('the waiting time of an order', () => {
  const placedAt = '2026-11-26T20:00:00Z';
  const at = (seconds: number) => Date.parse(placedAt) + seconds * 1000;

  it('counts whole minutes since the order arrived', () => {
    expect(minutesSince(placedAt, at(59))).toBe(0);
    expect(minutesSince(placedAt, at(60))).toBe(1);
    expect(minutesSince(placedAt, at(12 * 60 + 59))).toBe(12);
  });

  it('never counts negative minutes when the clocks differ a little', () => {
    expect(minutesSince(placedAt, at(-30))).toBe(0);
  });

  it('says it just arrived, then minutes, then hours', () => {
    expect(waitLabel(0)).toBe('Recién');
    expect(waitLabel(1)).toBe('hace 1 min');
    expect(waitLabel(59)).toBe('hace 59 min');
    expect(waitLabel(60)).toBe('hace 1 h');
    expect(waitLabel(65)).toBe('hace 1 h 5 min');
    expect(waitLabel(120)).toBe('hace 2 h');
  });

  it('turns late at 10 minutes and overdue at 20', () => {
    expect(waitTone(9, 'PLACED')).toBe('calm');
    expect(waitTone(10, 'PLACED')).toBe('late');
    expect(waitTone(19, 'IN_PREPARATION')).toBe('late');
    expect(waitTone(20, 'ACCEPTED')).toBe('overdue');
  });

  it('stays calm once the order is ready, because the customer is the one to come', () => {
    expect(waitTone(45, 'READY')).toBe('calm');
  });
});

describe('what an order has', () => {
  it('counts its units and lists its products', () => {
    expect(unitsOf(order(1, 'PICKED_UP'))).toBe(3);
    expect(itemsSummary(order(1, 'PICKED_UP'))).toBe('2 × Silpancho, 1 × Somó');
  });
});

describe('the summary of today', () => {
  const now = Date.parse('2026-11-26T22:00:00Z');

  it('counts the orders finished today and adds up the completed ones', () => {
    const summary = todaySummary(
      {
        items: [
          order(5, 'PICKED_UP', '2026-11-26T21:00:00Z', 45.5),
          order(4, 'PICKED_UP', '2026-11-26T20:00:00Z', 30.25),
          order(3, 'REJECTED', '2026-11-26T19:00:00Z', 80),
          order(2, 'CANCELLED', '2026-11-26T18:00:00Z', 15),
          order(1, 'PICKED_UP', '2026-11-25T18:00:00Z', 100),
        ],
        totalPages: 1,
      },
      now,
      LA_PAZ,
    );

    expect(summary).toEqual({
      completed: 2,
      rejected: 1,
      cancelled: 1,
      sales: 75.75,
      coversWholeDay: true,
    });
  });

  it('uses the local day of the restaurant, not the UTC one', () => {
    const lateAtNight = Date.parse('2026-11-27T02:00:00Z');

    const summary = todaySummary(
      { items: [order(1, 'PICKED_UP', '2026-11-26T23:30:00Z')], totalPages: 1 },
      lateAtNight,
      LA_PAZ,
    );

    expect(summary.completed).toBe(1);
  });

  it('warns that it may miss orders when the whole page is from today and there are more', () => {
    const items = [order(2, 'PICKED_UP'), order(1, 'PICKED_UP')];

    expect(todaySummary({ items, totalPages: 2 }, now, LA_PAZ).coversWholeDay).toBe(false);
    expect(todaySummary({ items, totalPages: 1 }, now, LA_PAZ).coversWholeDay).toBe(true);
  });
});
