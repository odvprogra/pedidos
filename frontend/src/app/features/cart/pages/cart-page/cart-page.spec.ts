import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { Account } from '@core/auth/account';
import { SessionStore } from '@core/auth/session-store';
import { CartRestaurant } from '@core/cart/cart';
import { CartStore } from '@core/cart/cart-store';
import { Announcer } from '@shared/ui/live-region/announcer';
import { Order } from '../../models/order';
import { CartPage } from './cart-page';

const ORDERS_URL = '/api/v1/orders';
const PHONE_URL = '/api/v1/auth/me/phone';
const LA_CASONA: CartRestaurant = { id: 4, name: 'La Casona', address: 'Calle Sucre 245' };
const ANA: Account = {
  id: 7,
  name: 'Ana Rojas',
  email: 'ana@correo.com',
  role: 'CUSTOMER',
  phone: '71234567',
};
const ANA_WITHOUT_PHONE: Account = { ...ANA, phone: null };
const OWNER: Account = {
  id: 3,
  name: 'Luis Pérez',
  email: 'luis@correo.com',
  role: 'OWNER',
  phone: null,
};
const PLACED: Order = {
  id: 42,
  restaurantId: 4,
  restaurantName: 'La Casona',
  restaurantAddress: 'Calle Sucre 245',
  customerName: 'Ana Rojas',
  customerPhone: '71234567',
  note: null,
  status: 'PLACED',
  rejectionReason: null,
  total: 110.5,
  placedAt: '2026-11-08T15:00:00Z',
  updatedAt: '2026-11-08T15:00:00Z',
  items: [
    { productId: 10, productName: 'Silpancho', unitPrice: 50, quantity: 2, subtotal: 100 },
    { productId: 12, productName: 'Limonada', unitPrice: 10.5, quantity: 1, subtotal: 10.5 },
  ],
};

describe('CartPage', () => {
  let fixture: ComponentFixture<CartPage>;
  let httpTesting: HttpTestingController;
  let cart: CartStore;
  let session: SessionStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    httpTesting = TestBed.inject(HttpTestingController);
    cart = TestBed.inject(CartStore);
    session = TestBed.inject(SessionStore);
  });

  afterEach(() => {
    httpTesting.verify();
    localStorage.clear();
  });

  function announced(): string[] {
    return TestBed.inject(Announcer)
      .shown()
      .map(({ message }) => message);
  }

  async function openAs(account: Account | null): Promise<void> {
    if (account) {
      session.signIn(account);
    } else {
      session.clear();
    }
    fixture = TestBed.createComponent(CartPage);
    await fixture.whenStable();
  }

  function fillCart(): void {
    cart.add(LA_CASONA, { id: 10, name: 'Silpancho', price: 45 });
    cart.add(LA_CASONA, { id: 10, name: 'Silpancho', price: 45 });
    cart.add(LA_CASONA, { id: 12, name: 'Limonada', price: 10.5 });
  }

  function page(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function text(): string {
    return (page().textContent ?? '').replace(/\s+/g, ' ');
  }

  function textOf(selector: string): string {
    return (page().querySelector(selector)?.textContent ?? '').replace(/\s+/g, ' ').trim();
  }

  function lines(): string[] {
    return Array.from(page().querySelectorAll('app-cart-line h3'), (name) =>
      (name.textContent ?? '').trim(),
    );
  }

  function button(label: string): HTMLButtonElement {
    const found = Array.from(page().querySelectorAll('button')).find((candidate) =>
      candidate.textContent?.includes(label),
    );
    if (!found) {
      throw new Error(`No button says ${label}`);
    }
    return found;
  }

  function link(label: string): HTMLAnchorElement {
    const found = Array.from(page().querySelectorAll('a')).find(
      (candidate) => candidate.textContent?.trim() === label,
    );
    if (!found) {
      throw new Error(`No link says ${label}`);
    }
    return found;
  }

  function alert(): HTMLElement | null {
    return page().querySelector('[role="alert"]');
  }

  function field(id: string): HTMLInputElement {
    const found = page().querySelector<HTMLInputElement>(`#${id}`);
    if (!found) {
      throw new Error(`No field ${id}`);
    }
    return found;
  }

  async function type(id: string, value: string): Promise<void> {
    field(id).value = value;
    field(id).dispatchEvent(new Event('input'));
    field(id).dispatchEvent(new Event('blur'));
    await fixture.whenStable();
  }

  async function click(target: HTMLElement): Promise<void> {
    target.click();
    await fixture.whenStable();
  }

  async function failWith(status: number, code?: string): Promise<void> {
    httpTesting
      .expectOne(ORDERS_URL)
      .flush({ status, detail: 'Detalle del servidor', code }, { status, statusText: 'Error' });
    await fixture.whenStable();
  }

  describe('an empty cart', () => {
    it('invites to look for restaurants', async () => {
      await openAs(ANA);

      expect(textOf('h1')).toBe('Tu carrito');
      expect(text()).toContain('Tu carrito está vacío');
      expect(link('Ver restaurantes').getAttribute('href')).toBe('/restaurantes');
      expect(page().querySelector('app-cart-line')).toBeNull();
    });
  });

  describe('a cart with products', () => {
    beforeEach(() => fillCart());

    it('lists the products of the restaurant with the total of the cart', async () => {
      await openAs(ANA);

      expect(lines()).toEqual(['Silpancho', 'Limonada']);
      expect(link('La Casona').getAttribute('href')).toBe('/restaurantes/4');
      expect(textOf('[data-cart-units]')).toBe('3');
      expect(textOf('[data-cart-subtotal]')).toBe('Bs 100,50');
      expect(
        page().querySelector('[data-cart-subtotal]')?.previousElementSibling?.textContent,
      ).toBe('Total');
      expect(text()).toContain('Retiras en Calle Sucre 245');
    });

    it('updates the subtotal when a quantity changes', async () => {
      await openAs(ANA);

      await click(page().querySelector('[data-increase]') as HTMLElement);

      expect(cart.quantityOf(10)).toBe(3);
      expect(textOf('[data-cart-subtotal]')).toBe('Bs 145,50');
      expect(textOf('[data-cart-announcement]')).toBe(
        'Silpancho: 3 unidades. Total del carrito Bs 145,50.',
      );
    });

    it('offers to remove a product only when one unit is left', async () => {
      await openAs(ANA);

      const silpancho = page().querySelector('app-cart-line') as HTMLElement;
      expect(silpancho.querySelector('[data-decrease]')?.textContent).toContain('Una unidad menos');
      expect(text()).not.toContain('Quitar Silpancho');
      expect(text()).toContain('Quitar Limonada del carrito');
    });

    it('removes a product, says so and takes the focus to the next one', async () => {
      cart.setQuantity(10, 1);
      await openAs(ANA);

      await click(button('Quitar Silpancho'));

      expect(lines()).toEqual(['Limonada']);
      expect(textOf('[data-cart-announcement]')).toBe(
        'Quitaste Silpancho del carrito. Tienes 1 producto.',
      );
      expect(document.activeElement).toBe(page().querySelector('app-cart-line [data-increase]'));
    });

    it('takes the focus to the previous product when the last one is removed', async () => {
      await openAs(ANA);

      await click(button('Quitar Limonada'));

      expect(document.activeElement).toBe(page().querySelector('app-cart-line [data-increase]'));
    });

    it('shows the empty cart once the last product is removed', async () => {
      cart.setQuantity(10, 1);
      await openAs(ANA);

      await click(button('Quitar Silpancho'));
      await click(button('Quitar Limonada'));

      expect(text()).toContain('Tu carrito está vacío');
      expect(textOf('[data-cart-announcement]')).toBe('Quitaste Limonada. Tu carrito quedó vacío.');
      expect(cart.restaurant()).toBeNull();
      expect(document.activeElement).toBe(page().querySelector('h1'));
    });

    it('ignores the second tap of a double tap on the trash', async () => {
      await openAs(ANA);
      const trash = button('Quitar Limonada');

      trash.dispatchEvent(new MouseEvent('click', { detail: 2, bubbles: true }));
      await fixture.whenStable();

      expect(lines()).toEqual(['Silpancho', 'Limonada']);
    });

    it('shows the reason a confirmation failed inside the bar of the phone', async () => {
      await openAs(ANA);

      await click(button('Confirmar pedido'));
      await failWith(422, 'order.product_unavailable');

      expect(page().querySelector('[data-cart-bar] [role="alert"]')).toBeTruthy();
    });

    it('keeps the total and the way to confirm in a bar at the bottom of the phone', async () => {
      await openAs(ANA);

      const bar = textOf('[data-cart-bar]');
      expect(bar).toContain('Confirmar pedido');
      expect(bar).toContain('Total');
      expect(bar).toContain('Bs 100,50');
      expect(page().querySelectorAll('button[appButton]')).toHaveLength(1);
    });

    it('asks a visitor to log in and come back to the cart', async () => {
      await openAs(null);

      expect(link('Ingresar para confirmar').getAttribute('href')).toBe(
        '/ingresar?returnUrl=%2Fcarrito',
      );
      expect(link('Crea una').getAttribute('href')).toBe('/registro?returnUrl=%2Fcarrito');
      expect(page().querySelector('button[appButton]')).toBeNull();
      expect(page().querySelector('#cart-note')).toBeTruthy();
      expect(page().querySelector('[data-cart-phone]')).toBeNull();
    });

    it('tells an owner that only customers place orders', async () => {
      await openAs(OWNER);

      expect(alert()?.textContent).toContain('Solo las cuentas de cliente pueden hacer pedidos');
      expect(text()).not.toContain('Confirmar pedido');
      expect(text()).not.toContain('Ingresar para confirmar');
      expect(page().querySelector('#cart-note')).toBeNull();
      expect(page().querySelector('[data-cart-phone]')).toBeNull();
    });

    it('lets an owner only empty the cart', async () => {
      await openAs(OWNER);

      expect(button('Quitar Limonada').getAttribute('aria-disabled')).toBe('true');
      expect(text()).not.toContain('Agregar más productos');

      await click(button('Vaciar carrito'));

      expect(cart.count()).toBe(0);
      expect(text()).toContain('Tu carrito está vacío');
      expect(document.activeElement).toBe(page().querySelector('h1'));
    });
  });

  describe('placing the order', () => {
    beforeEach(async () => {
      fillCart();
      await openAs(ANA);
    });

    it('sends only the restaurant, the products, their quantities and the note', async () => {
      await click(button('Confirmar pedido'));

      const request = httpTesting.expectOne(ORDERS_URL);
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({
        restaurantId: 4,
        items: [
          { productId: 10, quantity: 2 },
          { productId: 12, quantity: 1 },
        ],
        note: null,
      });
      request.flush(PLACED);
    });

    it('keeps the note in the cart and sends it without surrounding spaces', async () => {
      await type('cart-note', '  Sin cebolla ');

      expect(cart.note()).toBe('  Sin cebolla ');
      expect(localStorage.getItem('pedidos.cart')).toContain('Sin cebolla');
      expect(textOf('[data-note-count]')).toBe('14/200');

      await click(button('Confirmar pedido'));
      const request = httpTesting.expectOne(ORDERS_URL);
      expect(request.request.body.note).toBe('Sin cebolla');
      request.flush({ ...PLACED, note: 'Sin cebolla' });
      await fixture.whenStable();

      expect(textOf('[data-order-note]')).toBe('Tu nota para el local: Sin cebolla');
    });

    it('shows the phone the restaurant will call and lets the customer keep it', async () => {
      expect(textOf('[data-phone]')).toBe('7123 4567');

      await click(button('Cambiar'));

      expect(document.activeElement).toBe(field('cart-phone'));
      expect(field('cart-phone').value).toBe('7123 4567');

      field('cart-phone').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await fixture.whenStable();

      expect(page().querySelector('#cart-phone')).toBeNull();
      expect(document.activeElement).toBe(button('Cambiar'));
    });

    it('asks again for the phone when the order says the account has none', async () => {
      await click(button('Confirmar pedido'));
      await failWith(422, 'order.phone_required');

      expect(alert()?.textContent).toContain('Agrega tu teléfono para confirmar el pedido.');
      expect(field('cart-phone').value).toBe('');
      expect(document.activeElement).toBe(field('cart-phone'));
    });

    it('shows that it is working and ignores a second tap', async () => {
      await click(button('Confirmar pedido'));
      await click(button('Confirmando pedido…'));

      expect(button('Confirmando pedido…').getAttribute('aria-disabled')).toBe('true');
      expect(page().querySelector('[data-increase]')?.getAttribute('aria-disabled')).toBe('true');
      expect(announced()).toEqual(['Confirmando tu pedido…']);
      httpTesting.expectOne(ORDERS_URL).flush(PLACED);
    });

    it('confirms the order with the total of the backend and empties the cart', async () => {
      await click(button('Confirmar pedido'));
      httpTesting.expectOne(ORDERS_URL).flush(PLACED);
      await fixture.whenStable();

      expect(textOf('h1')).toBe('¡Pedido confirmado!');
      expect(textOf('h2')).toBe('Pedido #42');
      expect(textOf('[data-total]')).toBe('Bs 110,50');
      expect(text()).toContain('Retíralo en Calle Sucre 245');
      expect(page().querySelector('a[data-directions]')?.getAttribute('href')).toBe(
        'https://www.google.com/maps/search/?api=1&query=La%20Casona%2C%20Calle%20Sucre%20245',
      );
      expect(cart.count()).toBe(0);
      expect(document.activeElement).toBe(page().querySelector('h1'));
      expect(TestBed.inject(Title).getTitle()).toBe('Pedido confirmado | Pedidos');
    });

    it('keeps the cart and says so when the restaurant is not taking orders', async () => {
      await click(button('Confirmar pedido'));
      await failWith(422, 'order.restaurant_unavailable');

      expect(alert()?.textContent).toContain(
        'La Casona no está recibiendo pedidos ahora. Tu carrito queda guardado para cuando abra.',
      );
      expect(cart.count()).toBe(3);
      expect(button('Confirmar pedido').getAttribute('aria-disabled')).toBe('false');
    });

    it('sends the customer back to the menu when a product cannot be ordered', async () => {
      await click(button('Confirmar pedido'));
      await failWith(422, 'order.product_unavailable');

      expect(alert()?.textContent).toContain('se agotó o ya no está en el menú');
      expect(link('Revisar el menú').getAttribute('href')).toBe('/restaurantes/4');
      expect(lines()).toEqual(['Silpancho', 'Limonada']);
    });

    it('explains that the server cannot be reached and lets the customer try again', async () => {
      await click(button('Confirmar pedido'));
      httpTesting.expectOne(ORDERS_URL).error(new ProgressEvent('error'));
      await fixture.whenStable();

      expect(alert()?.textContent).toContain('No hay conexión');

      await click(button('Confirmar pedido'));
      httpTesting.expectOne(ORDERS_URL).flush(PLACED);
      await fixture.whenStable();

      expect(textOf('h1')).toBe('¡Pedido confirmado!');
    });

    it('drops the error once the cart changes', async () => {
      await click(button('Confirmar pedido'));
      await failWith(422, 'order.product_unavailable');

      await click(button('Quitar Limonada'));

      expect(alert()).toBeNull();
    });
  });

  describe('a customer without a phone', () => {
    beforeEach(async () => {
      fillCart();
      await openAs(ANA_WITHOUT_PHONE);
    });

    it('asks for the phone before placing the order', async () => {
      expect(page().querySelector('[data-cart-phone] label')?.textContent?.trim()).toBe(
        'Tu teléfono',
      );

      await click(button('Confirmar pedido'));

      expect(textOf('#cart-phone-message')).toBe('Escribe tu teléfono para confirmar el pedido.');
      expect(document.activeElement).toBe(field('cart-phone'));
      httpTesting.expectNone(PHONE_URL);
      httpTesting.expectNone(ORDERS_URL);
    });

    it('saves the phone in the account and then places the order', async () => {
      await type('cart-phone', '7123-4567');
      await click(button('Confirmar pedido'));

      const saving = httpTesting.expectOne(PHONE_URL);
      expect(saving.request.method).toBe('PUT');
      expect(saving.request.body).toEqual({ phone: '7123-4567' });
      httpTesting.expectNone(ORDERS_URL);
      saving.flush({ ...ANA, phone: '71234567' });
      await fixture.whenStable();
      httpTesting.expectOne(ORDERS_URL).flush(PLACED);
      await fixture.whenStable();

      expect(session.account()?.phone).toBe('71234567');
      expect(textOf('h1')).toBe('¡Pedido confirmado!');
    });

    it('places no order when the account refuses the phone', async () => {
      await type('cart-phone', '71234567890');
      await click(button('Confirmar pedido'));

      httpTesting
        .expectOne(PHONE_URL)
        .flush(
          { status: 422, detail: 'El teléfono no vale', code: 'identity.invalid_phone' },
          { status: 422, statusText: 'Unprocessable Content' },
        );
      await fixture.whenStable();

      expect(textOf('#cart-phone-message')).toBe(
        'Escribe un teléfono de 7 a 15 dígitos, como 7123 4567.',
      );
      expect(document.activeElement).toBe(field('cart-phone'));
      expect(button('Confirmar pedido').getAttribute('aria-disabled')).toBe('false');
      httpTesting.expectNone(ORDERS_URL);
    });

    it('keeps the saved phone when the order fails afterwards', async () => {
      await type('cart-phone', '71234567');
      await click(button('Confirmar pedido'));
      httpTesting.expectOne(PHONE_URL).flush(ANA);
      await fixture.whenStable();
      await failWith(422, 'order.restaurant_unavailable');

      expect(page().querySelector('#cart-phone')).toBeNull();
      expect(textOf('[data-phone]')).toBe('7123 4567');
      expect(alert()?.textContent).toContain('La Casona no está recibiendo pedidos ahora.');
    });
  });
});
