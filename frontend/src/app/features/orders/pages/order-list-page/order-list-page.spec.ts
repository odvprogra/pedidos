import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Page } from '@core/http/page';
import { FakeEventSources } from '@core/live/fake-event-sources';
import { OPEN_EVENT_SOURCE } from '@core/live/server-events';
import { Announcer } from '@shared/ui/live-region/announcer';
import { CartStore } from '@core/cart/cart-store';
import { Router } from '@angular/router';
import { Order } from '../../models/order';
import { OrderListPage } from './order-list-page';

const LIST_URL = '/api/v1/orders';

function order(id: number, restaurantName: string, status: Order['status']): Order {
  return {
    id,
    restaurantId: 4,
    restaurantName,
    restaurantAddress: 'Calle Sucre 245',
    customerName: 'Ana Rojas',
    customerPhone: '71234567',
    note: null,
    status,
    rejectionReason: null,
    total: 90,
    placedAt: '2026-11-08T15:00:00Z',
    updatedAt: '2026-11-08T15:00:00Z',
    items: [{ productId: 10, productName: 'Silpancho', unitPrice: 45, quantity: 2, subtotal: 90 }],
  };
}

const NEWEST = order(43, 'El Fogón', 'PLACED');
const OLDER = order(42, 'La Casona', 'PICKED_UP');

function pageOf(
  items: Order[],
  page = 0,
  totalItems = items.length,
  totalPages = Math.ceil(totalItems / 10),
): Page<Order> {
  return { items, page, size: 10, totalItems, totalPages };
}

describe('OrderListPage', () => {
  let fixture: ComponentFixture<OrderListPage>;
  let httpTesting: HttpTestingController;
  let events: FakeEventSources;

  beforeEach(async () => {
    events = new FakeEventSources();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: OPEN_EVENT_SOURCE, useValue: events.open },
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(OrderListPage);
    await fixture.whenStable();
  });

  afterEach(() => httpTesting.verify());

  function announced(): string[] {
    return TestBed.inject(Announcer)
      .shown()
      .map(({ message }) => message);
  }

  function page(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function text(): string {
    return (page().textContent ?? '').replace(/\s+/g, ' ');
  }

  function titles(): string[] {
    return Array.from(page().querySelectorAll('li h3'), (title) =>
      (title.textContent ?? '').replace(/\s+/g, ' ').trim(),
    );
  }

  function list(): HTMLElement | null {
    return page().querySelector('[data-order-list]');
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

  function expectPage(pageNumber: number) {
    const request = httpTesting.expectOne(
      (candidate) => candidate.url === LIST_URL && candidate.params.get('page') === `${pageNumber}`,
    );
    expect(request.request.params.get('size')).toBe('10');
    return request;
  }

  async function respond(result: Page<Order>): Promise<void> {
    expectPage(result.page).flush(result);
    await fixture.whenStable();
  }

  async function fail(pageNumber: number): Promise<void> {
    expectPage(pageNumber).flush(
      { status: 500, detail: 'Detalle del servidor' },
      { status: 500, statusText: 'Error' },
    );
    await fixture.whenStable();
  }

  describe('the first load', () => {
    it('shows a placeholder while the orders load', async () => {
      expect(page().querySelector('[appskeleton]')).toBeTruthy();
      expect(announced()).toEqual(['Cargando tus pedidos…']);

      await respond(pageOf([NEWEST]));

      expect(page().querySelector('[appskeleton]')).toBeNull();
      expect(announced()).toEqual([]);
    });

    it('shows each order in the order of the API with its status', async () => {
      await respond(pageOf([NEWEST, OLDER]));

      expect(titles()).toEqual(['Pedido #43 · El Fogón', 'Pedido #42 · La Casona']);
      const statuses = Array.from(page().querySelectorAll('li [data-status]'), (status) =>
        status.textContent?.trim(),
      );
      expect(statuses).toEqual(['Pendiente', 'Completado']);
      expect(page().querySelector('[data-total-orders]')?.textContent).toContain('2 pedidos');
    });

    it('explains that there are no orders yet and offers the restaurants', async () => {
      await respond(pageOf([]));

      expect(text()).toContain('Todavía no hiciste pedidos');
      const link = page().querySelector('a') as HTMLAnchorElement;
      expect(link.textContent?.trim()).toBe('Ver restaurantes');
      expect(link.getAttribute('href')).toBe('/restaurantes');
      expect(list()).toBeNull();
      expect(page().querySelector('[data-total-orders]')).toBeNull();
    });

    it('explains that the orders could not load and loads them again', async () => {
      await fail(0);

      const alert = page().querySelector('[role="alert"]');
      expect(alert?.textContent).toContain('No pudimos cargar tus pedidos');
      expect(alert?.textContent).toContain('Detalle del servidor');

      button('Reintentar').click();
      await respond(pageOf([NEWEST]));

      expect(page().querySelector('[role="alert"]')).toBeNull();
      expect(titles()).toEqual(['Pedido #43 · El Fogón']);
      expect(document.activeElement).toBe(page().querySelector('h1'));
    });

    it('keeps the error in view while it loads again and asks only once', async () => {
      await fail(0);
      const retry = button('Reintentar');
      retry.focus();

      retry.click();
      await fixture.whenStable();
      retry.click();

      expect(page().querySelector('app-load-error')?.textContent).toContain(
        'No pudimos cargar tus pedidos',
      );
      expect(page().querySelector('[appskeleton]')).toBeNull();
      expect(retry.textContent).toContain('Reintentando…');
      expect(document.activeElement).toBe(retry);
      await respond(pageOf([NEWEST]));

      expect(page().querySelector('app-load-error')).toBeNull();
      expect(titles()).toEqual(['Pedido #43 · El Fogón']);
    });

    it('keeps retrying in view when the page it retries is empty now', async () => {
      await respond(pageOf([NEWEST], 0, 15));
      button('Siguiente').click();
      await fixture.whenStable();
      await fail(1);
      const retry = button('Reintentar');
      retry.focus();

      retry.click();
      await fixture.whenStable();
      expectPage(1).flush(pageOf([], 1, 5, 1));
      await fixture.whenStable();

      expect(retry.textContent).toContain('Reintentando…');
      expect(document.activeElement).toBe(retry);
      await respond(pageOf([NEWEST]));

      expect(page().querySelector('app-load-error')).toBeNull();
      expect(titles()).toEqual(['Pedido #43 · El Fogón']);
    });

    it('cancels the request when the customer leaves before it answers', () => {
      fixture.destroy();

      expect(expectPage(0).cancelled).toBe(true);
    });
  });

  describe('the pages', () => {
    const MANY = 25;

    it('offers no pagination when everything fits in one page', async () => {
      await respond(pageOf([NEWEST, OLDER]));

      expect(page().querySelector('app-pagination')).toBeNull();
    });

    it('goes to the next page keeping the current one in view meanwhile', async () => {
      await respond(pageOf([NEWEST], 0, MANY));

      button('Siguiente').click();
      await fixture.whenStable();

      const request = expectPage(1);
      expect(titles()).toEqual(['Pedido #43 · El Fogón']);
      expect(list()?.getAttribute('aria-busy')).toBe('true');
      expect(button('Siguiente').getAttribute('aria-disabled')).toBe('true');
      request.flush(pageOf([OLDER], 1, MANY));
      await fixture.whenStable();

      expect(titles()).toEqual(['Pedido #42 · La Casona']);
      expect(list()?.getAttribute('aria-busy')).toBe('false');
      expect(text()).toContain('Página 2 de 3');
      expect(document.activeElement).toBe(page().querySelector('h1'));
    });

    it('takes the focus to retry when a page cannot load', async () => {
      await respond(pageOf([NEWEST], 0, MANY));

      button('Siguiente').click();
      await fail(1);

      expect(document.activeElement).toBe(button('Reintentar'));
    });

    it('moves to the last page when the requested one is left empty', async () => {
      await respond(pageOf([NEWEST], 0, MANY));
      button('Siguiente').click();
      await respond(pageOf([OLDER], 1, MANY));
      button('Siguiente').click();
      await fixture.whenStable();

      expectPage(2).flush(pageOf([], 2, 15, 2));
      await fixture.whenStable();
      await respond(pageOf([OLDER], 1, 15, 2));

      expect(titles()).toEqual(['Pedido #42 · La Casona']);
      expect(text()).toContain('Página 2 de 2');
    });
  });
  describe('the sections', () => {
    it('puts the orders in progress first, the ready ones on top, and the rest below', async () => {
      const ready = order(41, 'Pollos Kiki', 'READY');
      await respond(pageOf([NEWEST, OLDER, ready]));

      const active = Array.from(page().querySelectorAll('[data-active-orders] li h3'), (title) =>
        title.textContent?.replace(/\s+/g, ' ').trim(),
      );
      const past = Array.from(page().querySelectorAll('[data-past-orders] li h3'), (title) =>
        title.textContent?.replace(/\s+/g, ' ').trim(),
      );
      expect(active).toEqual(['Pedido #41 · Pollos Kiki', 'Pedido #43 · El Fogón']);
      expect(past).toEqual(['Pedido #42 · La Casona']);
      expect(page().querySelector('[data-ready-strip]')?.textContent).toContain(
        '¡Listo para retirar!',
      );
    });

    it('says what each order had instead of only how many products', async () => {
      await respond(pageOf([OLDER]));

      expect(page().querySelector('[data-summary]')?.textContent?.trim()).toBe('2 × Silpancho');
      expect(page().querySelector('[data-active-orders]')).toBeNull();
    });
  });

  describe('ordering again', () => {
    const RESTAURANT_URL = '/api/v1/restaurants/4';
    const MENU_URL = '/api/v1/restaurants/4/catalog';
    const LA_CASONA = { id: 4, name: 'La Casona', address: 'Calle Sucre 245', open: true };

    afterEach(() => localStorage.clear());

    function menuWith(available: boolean) {
      return {
        categories: [{ products: [{ id: 10, name: 'Silpancho', price: 48, available }] }],
      };
    }

    async function answer(restaurant = LA_CASONA, menu = menuWith(true)): Promise<void> {
      httpTesting.expectOne(RESTAURANT_URL).flush(restaurant);
      httpTesting.expectOne(MENU_URL).flush(menu);
      await fixture.whenStable();
    }

    function notice(): string {
      return (page().querySelector('app-sticky-notice')?.textContent ?? '')
        .replace(/\s+/g, ' ')
        .trim();
    }

    it('fills the cart with the same products at today’s price and opens it', async () => {
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      await respond(pageOf([OLDER]));

      button('Pedir de nuevo').click();
      await fixture.whenStable();
      expect(button('Armando tu carrito…').getAttribute('aria-disabled')).toBe('true');
      await answer();

      const cart = TestBed.inject(CartStore);
      expect(cart.restaurant()?.name).toBe('La Casona');
      expect(cart.items()).toEqual([{ productId: 10, name: 'Silpancho', price: 48, quantity: 2 }]);
      expect(navigate).toHaveBeenCalledWith('/carrito');
    });

    it('asks before replacing a cart that already has products', async () => {
      const cart = TestBed.inject(CartStore);
      cart.add(
        { id: 7, name: 'El Fogón', address: 'Av. Banzer 120' },
        { id: 20, name: 'Napolitana', price: 70 },
      );
      vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      await respond(pageOf([OLDER]));

      button('Pedir de nuevo').click();
      await fixture.whenStable();

      expect(text()).toContain('¿Reemplazar tu carrito?');
      expect(text()).toContain('Se quitan los productos de El Fogón');
      httpTesting.expectNone(RESTAURANT_URL);

      button('Reemplazar').click();
      await fixture.whenStable();
      await answer();

      expect(cart.restaurant()?.name).toBe('La Casona');
    });

    it('adds what it can, says what is missing and offers the way to the cart', async () => {
      const partial = {
        ...OLDER,
        items: [
          ...OLDER.items,
          { productId: 11, productName: 'Fricasé', unitPrice: 48, quantity: 1, subtotal: 48 },
        ],
      };
      await respond(pageOf([partial]));

      button('Pedir de nuevo').click();
      await fixture.whenStable();
      await answer();

      expect(notice()).toContain('Agregamos lo demás a tu carrito. Fricasé ya no está disponible.');
      expect(page().querySelector('app-sticky-notice a')?.getAttribute('href')).toBe('/carrito');
      expect(TestBed.inject(CartStore).count()).toBe(2);
    });

    it('keeps the cart and says why when the restaurant is closed', async () => {
      await respond(pageOf([OLDER]));

      button('Pedir de nuevo').click();
      await fixture.whenStable();
      await answer({ ...LA_CASONA, open: false });

      expect(notice()).toContain('La Casona no recibe pedidos ahora. Prueba más tarde.');
      expect(TestBed.inject(CartStore).count()).toBe(0);
    });

    it('says when none of the products is available anymore', async () => {
      await respond(pageOf([OLDER]));

      button('Pedir de nuevo').click();
      await fixture.whenStable();
      await answer(LA_CASONA, menuWith(false));

      expect(notice()).toContain('Ninguno de los productos del pedido #42 está disponible ahora.');
      expect(TestBed.inject(CartStore).count()).toBe(0);
    });

    it('says the restaurant is gone when it cannot be found', async () => {
      await respond(pageOf([OLDER]));

      button('Pedir de nuevo').click();
      await fixture.whenStable();
      httpTesting
        .expectOne(RESTAURANT_URL)
        .flush(
          { status: 404, code: 'restaurant.not_found' },
          { status: 404, statusText: 'Not Found' },
        );
      expect(httpTesting.expectOne(MENU_URL).cancelled).toBe(true);
      await fixture.whenStable();

      expect(notice()).toContain('La Casona ya no está disponible.');
    });
  });

  describe('live', () => {
    const EVENTS_URL = '/api/v1/orders/events';

    function source() {
      return events.latest(EVENTS_URL);
    }

    async function hear(orderId: number, status: Order['status']): Promise<void> {
      source().emit('order', { orderId, status });
      await fixture.whenStable();
    }

    it('changes the status of an order in the list and announces it', async () => {
      await respond(pageOf([NEWEST, OLDER]));

      await hear(43, 'ACCEPTED');
      expect(list()?.getAttribute('aria-busy')).not.toBe('true');
      await respond(pageOf([{ ...NEWEST, status: 'ACCEPTED' }, OLDER]));

      expect(page().querySelector('li [data-status]')?.textContent?.trim()).toBe('Aceptado');
      expect(announced()).toEqual(['El Fogón aceptó tu pedido #43.']);
    });

    it('ignores the news of an order it already shows that way', async () => {
      await respond(pageOf([NEWEST, OLDER]));

      await hear(43, 'PLACED');

      httpTesting.expectNone((candidate) => candidate.url === LIST_URL);
    });

    it('ignores the news of an order on another page', async () => {
      await respond(pageOf([NEWEST], 0, 11));
      button('Siguiente').click();
      await fixture.whenStable();
      await respond(pageOf([OLDER], 1, 11));

      await hear(43, 'ACCEPTED');

      httpTesting.expectNone((candidate) => candidate.url === LIST_URL);
    });

    it('loads the list again when an order changes while it loads', async () => {
      await hear(43, 'ACCEPTED');
      await respond(pageOf([NEWEST]));
      await respond(pageOf([{ ...NEWEST, status: 'ACCEPTED' }]));

      expect(page().querySelector('li [data-status]')?.textContent?.trim()).toBe('Aceptado');
    });

    it('asks for the list again when the server refuses the live channel', async () => {
      await respond(pageOf([NEWEST]));

      source().refuse();
      await fixture.whenStable();
      await respond(pageOf([{ ...NEWEST, status: 'READY' }]));

      expect(page().querySelector('li [data-status]')?.textContent?.trim()).toBe('Listo');
    });

    it('keeps the list it has when the news cannot load', async () => {
      await respond(pageOf([NEWEST]));

      await hear(43, 'ACCEPTED');
      httpTesting
        .expectOne((candidate) => candidate.url === LIST_URL)
        .flush({ status: 500 }, { status: 500, statusText: 'Error' });
      await fixture.whenStable();

      expect(page().querySelector('li [data-status]')?.textContent?.trim()).toBe('Pendiente');
    });

    it('loads the list again when it reconnects', async () => {
      await respond(pageOf([NEWEST]));
      source().connect();

      source().drop();
      source().connect();
      await fixture.whenStable();
      await respond(pageOf([{ ...NEWEST, status: 'READY' }]));

      expect(page().querySelector('li [data-status]')?.textContent?.trim()).toBe('Listo');
    });
  });
});
