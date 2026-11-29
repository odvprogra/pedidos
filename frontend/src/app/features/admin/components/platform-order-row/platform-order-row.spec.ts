import { TestBed } from '@angular/core/testing';
import { PlatformOrder } from '../../models/platform-order';
import { PlatformOrderRow } from './platform-order-row';

const ORDER: PlatformOrder = {
  id: 42,
  restaurantId: 4,
  restaurantName: 'La Casona',
  customerName: 'Ana Rojas',
  status: 'PLACED',
  total: 90,
  placedAt: '2026-11-08T15:00:00Z',
  updatedAt: '2026-11-08T15:00:00Z',
  items: [{ productId: 10, productName: 'Silpancho', unitPrice: 45, quantity: 2, subtotal: 90 }],
};

describe('PlatformOrderRow', () => {
  it('names the order, its restaurant and the customer who placed it', async () => {
    const fixture = TestBed.createComponent(PlatformOrderRow);
    fixture.componentRef.setInput('order', ORDER);
    await fixture.whenStable();
    const row = fixture.nativeElement as HTMLElement;

    expect(row.querySelector('h3')?.textContent?.trim()).toBe('Pedido #42 · La Casona');
    expect(row.querySelector('[data-customer]')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'Cliente: Ana Rojas',
    );
  });
});
