import { OrderStatus } from '@shared/utils/order-status';
import { Menu, Order, itemsSummary, listNames, reorderPlan, splitOrders } from './order';

function order(id: number, status: OrderStatus, items = [item(10, 'Silpancho', 2)]): Order {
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
    total: 90,
    placedAt: '2026-11-26T15:00:00Z',
    updatedAt: '2026-11-26T15:00:00Z',
    items,
  };
}

function item(productId: number, productName: string, quantity: number) {
  return { productId, productName, unitPrice: 40, quantity, subtotal: 40 * quantity };
}

describe('the orders of a customer', () => {
  it('puts the orders in progress apart, the ready ones first', () => {
    const { active, past } = splitOrders([
      order(9, 'PLACED'),
      order(8, 'PICKED_UP'),
      order(7, 'READY'),
      order(6, 'IN_PREPARATION'),
      order(5, 'CANCELLED'),
      order(4, 'REJECTED'),
      order(3, 'ACCEPTED'),
    ]);

    expect(active.map(({ id }) => id)).toEqual([7, 9, 6, 3]);
    expect(past.map(({ id }) => id)).toEqual([8, 5, 4]);
  });

  it('sums up what an order had in a few words', () => {
    const many = order(1, 'PICKED_UP', [
      item(10, 'Pizza margarita', 2),
      item(11, 'Coca-Cola 2 L', 1),
      item(12, 'Helado', 1),
      item(13, 'Agua', 3),
    ]);

    expect(itemsSummary(order(1, 'PICKED_UP'))).toBe('2 × Silpancho');
    expect(itemsSummary(many)).toBe('2 × Pizza margarita, 1 × Coca-Cola 2 L y 2 más');
  });

  it('joins names the way people say them', () => {
    expect(listNames(['Fricasé'])).toBe('Fricasé');
    expect(listNames(['Fricasé', 'Somó'])).toBe('Fricasé y Somó');
    expect(listNames(['Fricasé', 'Somó', 'Té'])).toBe('Fricasé, Somó y Té');
  });
});

describe('ordering again', () => {
  const menu: Menu = {
    categories: [
      {
        products: [
          { id: 10, name: 'Silpancho', price: 42, available: true },
          { id: 11, name: 'Fricasé', price: 48, available: false },
        ],
      },
      { products: [{ id: 12, name: 'Mocochinchi', price: 15, available: true }] },
    ],
  };

  it('takes the products that are still available, at today’s price', () => {
    const past = order(1, 'PICKED_UP', [item(10, 'Silpancho', 2), item(12, 'Mocochinchi', 1)]);

    expect(reorderPlan(past, menu)).toEqual({
      lines: [
        { product: { id: 10, name: 'Silpancho', price: 42 }, quantity: 2 },
        { product: { id: 12, name: 'Mocochinchi', price: 15 }, quantity: 1 },
      ],
      missing: [],
    });
  });

  it('leaves out what is sold out or no longer on the menu', () => {
    const past = order(1, 'PICKED_UP', [
      item(10, 'Silpancho', 1),
      item(11, 'Fricasé', 1),
      item(99, 'Sopa de maní', 1),
    ]);

    const plan = reorderPlan(past, menu);

    expect(plan.lines.map((line) => line.product.name)).toEqual(['Silpancho']);
    expect(plan.missing).toEqual(['Fricasé', 'Sopa de maní']);
  });
});
