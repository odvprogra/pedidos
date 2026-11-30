import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Page } from '@core/http/page';
import { FakeEventSources } from '@core/live/fake-event-sources';
import { INTERRUPTION_GRACE_MS } from '@core/live/live-connection';
import { OPEN_EVENT_SOURCE } from '@core/live/server-events';
import { NOW } from '@core/time/clock';
import { FakeMediaQueryList } from '@shared/utils/fake-media-query-list';
import { MATCH_MEDIA } from '@shared/utils/media-query';
import { OrderStatus } from '@shared/utils/order-status';
import { Announcer } from '@shared/ui/live-region/announcer';
import { NewOrderChime } from '../../data-access/new-order-chime';
import { Order } from '../../models/order';
import { OrdersPage } from './orders-page';

@Component({ template: '', changeDetection: ChangeDetectionStrategy.OnPush })
class RestaurantStub {}

const ORDERS_URL = '/api/v1/restaurants/mine/orders';
const EVENTS_URL = '/api/v1/restaurants/mine/orders/events';
const ACTIVE_URL = `${ORDERS_URL}?status=PLACED&status=ACCEPTED&status=IN_PREPARATION&status=READY&page=0&size=100`;
const TITLE = 'Pedidos del restaurante | Pedidos';
const IN_PROGRESS = ['PLACED', 'ACCEPTED', 'IN_PREPARATION', 'READY'];
const FINISHED = ['PICKED_UP', 'REJECTED', 'CANCELLED'];
const NOW_AT = Date.parse('2026-11-08T15:25:00Z');

class FakeChime {
  plays = 0;
  unlocks = 0;
  playable = true;

  play(): Promise<boolean> {
    this.plays += 1;
    return Promise.resolve(this.playable);
  }

  unlock(): Promise<boolean> {
    this.unlocks += 1;
    return Promise.resolve(this.playable);
  }
}

function order(id: number, status: OrderStatus, placedAt = '2026-11-08T15:00:00Z'): Order {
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
    placedAt,
    updatedAt: placedAt,
    items: [{ productId: 10, productName: 'Silpancho', unitPrice: 45, quantity: 2, subtotal: 90 }],
  };
}

function pageOf(
  items: Order[],
  page = 0,
  totalItems = items.length,
  totalPages = Math.ceil(totalItems / 20),
): Page<Order> {
  return { items, page, size: 20, totalItems, totalPages };
}

describe('OrdersPage', () => {
  let harness: RouterTestingHarness;
  let httpTesting: HttpTestingController;
  let events: FakeEventSources;
  let chime: FakeChime;
  let screen: FakeMediaQueryList;

  beforeEach(async () => {
    events = new FakeEventSources();
    chime = new FakeChime();
    screen = new FakeMediaQueryList(true);
    TestBed.configureTestingModule({
      providers: [
        { provide: OPEN_EVENT_SOURCE, useValue: events.open },
        { provide: NewOrderChime, useValue: chime },
        { provide: NOW, useValue: () => NOW_AT },
        { provide: MATCH_MEDIA, useValue: () => screen.asList() },
        provideRouter([
          {
            path: 'mi-restaurante',
            children: [
              { path: '', component: RestaurantStub },
              { path: 'pedidos', component: OrdersPage },
            ],
          },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create('/mi-restaurante/pedidos');
  });

  afterEach(() => httpTesting.verify());

  function announced(): string[] {
    return TestBed.inject(Announcer)
      .shown()
      .map(({ message }) => message);
  }

  function page(): HTMLElement {
    return harness.routeNativeElement as HTMLElement;
  }

  function text(): string {
    return (page().textContent ?? '').replace(/\s+/g, ' ');
  }

  async function stable(): Promise<void> {
    await harness.fixture.whenStable();
  }

  function titles(): string[] {
    return Array.from(page().querySelectorAll('li h3'), (title) => title.textContent?.trim() ?? '');
  }

  function button(label: string, within: Element = page()): HTMLButtonElement {
    const found = Array.from(within.querySelectorAll('button')).find((candidate) =>
      candidate.textContent?.includes(label),
    );
    if (!found) {
      throw new Error(`No button says ${label}`);
    }
    return found;
  }

  function card(id: number): HTMLElement {
    const found = Array.from(page().querySelectorAll('article')).find(
      (candidate) => candidate.querySelector('h3')?.textContent?.trim() === `Pedido #${id}`,
    );
    if (!found) {
      throw new Error(`No card for order ${id}`);
    }
    return found as HTMLElement;
  }

  function squeeze(value: string | null | undefined): string {
    return (value ?? '').replace(/\s+/g, ' ').trim();
  }

  function notice(): HTMLElement | null {
    return page().querySelector('app-sticky-notice');
  }

  function expectList(statuses: string[], pageNumber = 0) {
    const request = httpTesting.expectOne(
      (candidate) =>
        candidate.url === ORDERS_URL &&
        candidate.params.get('page') === `${pageNumber}` &&
        JSON.stringify(candidate.params.getAll('status')) === JSON.stringify(statuses),
    );
    expect(request.request.params.get('size')).toBe(statuses === IN_PROGRESS ? '100' : '50');
    return request;
  }

  async function respond(result: Page<Order>, statuses = IN_PROGRESS): Promise<void> {
    expectList(statuses, result.page).flush(result);
    await stable();
  }

  function fail(url: string, status: number, code?: string): void {
    httpTesting
      .expectOne(url)
      .flush({ status, detail: 'Detalle del servidor', code }, { status, statusText: 'Error' });
  }

  describe('the list', () => {
    it('loads the orders in progress first while it shows a placeholder', async () => {
      expect(page().querySelector('[appskeleton]')).toBeTruthy();
      expect(announced()).toEqual(['Cargando los pedidos…']);

      await respond(pageOf([order(43, 'PLACED'), order(42, 'ACCEPTED')]));

      expect(page().querySelector('[appskeleton]')).toBeNull();
      expect(announced()).toEqual([]);
      expect(titles()).toEqual(['Pedido #43', 'Pedido #42']);
      expect(button('En curso').getAttribute('aria-pressed')).toBe('true');
      expect(button('Terminados').getAttribute('aria-pressed')).toBe('false');
    });

    it('explains that there are no orders in progress', async () => {
      await respond(pageOf([]));

      expect(text()).toContain('No tienes pedidos en curso');
      expect(page().querySelector('ul')).toBeNull();
    });

    it('switches to the finished orders from the first page', async () => {
      await respond(pageOf([order(43, 'PLACED')]));

      button('Terminados').click();
      await stable();
      await respond(pageOf([]), FINISHED);

      expect(button('Terminados').getAttribute('aria-pressed')).toBe('true');
      expect(text()).toContain('Todavía no hay pedidos terminados');
      expect(document.activeElement).toBe(page().querySelector('h1'));
    });

    it('keeps the empty message of the shown list while the other one loads', async () => {
      await respond(pageOf([]));

      button('Terminados').click();
      await stable();

      expect(text()).toContain('No tienes pedidos en curso');
      expect(text()).not.toContain('Todavía no hay pedidos terminados');
      await respond(pageOf([order(40, 'PICKED_UP')]), FINISHED);

      expect(titles()).toEqual(['Pedido #40']);
    });

    it('loads the same orders again, says so and keeps the focus on the button', async () => {
      await respond(pageOf([order(43, 'PLACED')]));
      const refresh = button('Actualizar');
      refresh.focus();

      refresh.click();
      await stable();

      expect(refresh.textContent).toContain('Actualizando…');
      expect(refresh.getAttribute('aria-disabled')).toBe('true');
      await respond(pageOf([order(44, 'PLACED'), order(43, 'PLACED')]));

      expect(titles()).toEqual(['Pedido #43', 'Pedido #44']);
      expect(refresh.textContent).toContain('Actualizar');
      expect(page().querySelector('[data-refresh-announcement]')?.textContent?.trim()).toBe(
        'Lista actualizada: 2 pedidos en curso.',
      );
      expect(document.activeElement).toBe(refresh);
    });

    it('shows how long each order has waited and warns about the late ones', async () => {
      await respond(
        pageOf([
          order(41, 'PLACED', '2026-11-08T15:24:30Z'),
          order(42, 'PLACED', '2026-11-08T15:13:00Z'),
          order(43, 'ACCEPTED', '2026-11-08T15:00:00Z'),
          order(44, 'READY', '2026-11-08T15:00:00Z'),
        ]),
      );

      const wait = (id: number) => card(id).querySelector('[data-wait]');
      expect(wait(41)?.textContent).toContain('Recién');
      expect(wait(41)?.getAttribute('data-tone')).toBe('calm');
      expect(wait(42)?.textContent).toContain('hace 12 min');
      expect(wait(42)?.getAttribute('data-tone')).toBe('late');
      expect(wait(43)?.textContent).toContain('hace 25 min');
      expect(wait(43)?.getAttribute('data-tone')).toBe('overdue');
      expect(wait(44)?.getAttribute('data-tone')).toBe('calm');
    });

    it('lists what to prepare without prices and closes with the units and the total', async () => {
      const big = {
        ...order(43, 'PLACED'),
        total: 92,
        items: [
          { productId: 10, productName: 'Silpancho', unitPrice: 40, quantity: 2, subtotal: 80 },
          { productId: 11, productName: 'Somó', unitPrice: 12, quantity: 1, subtotal: 12 },
        ],
      };
      await respond(pageOf([big]));

      const items = Array.from(card(43).querySelectorAll('[data-item]'), (item) =>
        squeeze(item.textContent),
      );
      expect(items).toEqual(['2 × Silpancho', '1 × Somó']);
      expect(squeeze(card(43).querySelector('[data-summary]')?.textContent)).toBe(
        '3 productos · Bs 92,00',
      );
      expect(card(43).querySelector('[data-status]')?.textContent?.trim()).toBe('Pendiente');
    });

    it('shows who to hand the order to, how to call them and the note for the kitchen', async () => {
      await respond(
        pageOf([
          { ...order(43, 'PLACED'), customerPhone: '+59171234567', note: 'Sin cebolla' },
          { ...order(44, 'PLACED'), customerName: 'Luis Paz', customerPhone: null },
        ]),
      );

      expect(squeeze(card(43).querySelector('[data-customer-name]')?.textContent)).toBe(
        'Ana Rojas',
      );
      const call = card(43).querySelector<HTMLAnchorElement>('a[data-phone]');
      expect(call?.getAttribute('href')).toBe('tel:+59171234567');
      expect(squeeze(call?.querySelector('[aria-hidden="true"]:not(svg)')?.textContent)).toBe(
        '+591 7123 4567',
      );
      expect(squeeze(call?.querySelector('.sr-only')?.textContent)).toBe(
        'Llamar a Ana Rojas al +591 7123 4567',
      );
      expect(squeeze(card(43).querySelector('[data-note]')?.textContent)).toBe('Nota: Sin cebolla');
      expect(squeeze(card(44).querySelector('[data-customer-name]')?.textContent)).toBe('Luis Paz');
      expect(card(44).querySelector('[data-phone]')).toBeNull();
      expect(card(44).querySelector('[data-note]')).toBeNull();
    });

    it('shows the finished orders in rows with what they had, and a summary of today', async () => {
      await showFinished(
        pageOf([
          { ...order(45, 'PICKED_UP', '2026-11-08T15:10:00Z'), total: 45.5 },
          { ...order(44, 'REJECTED', '2026-11-08T15:05:00Z'), total: 80 },
          { ...order(43, 'PICKED_UP', '2026-11-08T15:00:00Z'), total: 30.25 },
          { ...order(42, 'PICKED_UP', '2026-11-07T15:00:00Z'), total: 100 },
        ]),
      );

      expect(titles()).toEqual(['Pedido #45', 'Pedido #44', 'Pedido #43', 'Pedido #42']);
      expect(card(45).querySelector('[data-items]')?.textContent?.trim()).toBe('2 × Silpancho');
      expect(card(44).querySelector('[data-status]')?.textContent?.trim()).toBe('Rechazado');
      expect(squeeze(card(45).querySelector('[data-customer]')?.textContent)).toBe(
        'Cliente: Ana Rojas',
      );
      expect(card(45).querySelectorAll('button')).toHaveLength(0);
      const tiles = Array.from(
        page().querySelectorAll('[data-today] dl > div'),
        (tile) =>
          `${squeeze(tile.querySelector('dt')?.textContent)} ${squeeze(tile.querySelector('dd')?.textContent)}`,
      );
      expect(tiles).toEqual(['Completados 2', 'Rechazados 1', 'Cancelados 0', 'Ventas Bs 75,75']);
    });

    it('says when no order finished today', async () => {
      await showFinished(pageOf([order(42, 'PICKED_UP', '2026-11-07T15:00:00Z')]));

      expect(page().querySelector('[data-today]')?.textContent).toContain(
        'Hoy todavía no terminaste pedidos.',
      );
    });

    it('warns that today may not fit in the page and leaves the summary out of the next ones', async () => {
      const today = Array.from({ length: 50 }, (_, index) => order(200 - index, 'PICKED_UP'));
      await showFinished(pageOf(today, 0, 60, 2));

      expect(page().querySelector('[data-today]')?.textContent).toContain(
        'El resumen cuenta los últimos 50 pedidos; hoy terminaste más.',
      );

      button('Siguiente').click();
      await stable();
      expectList(FINISHED, 1).flush(pageOf([order(20, 'PICKED_UP')], 1, 60, 2));
      await stable();

      expect(page().querySelector('[data-today]')).toBeNull();
    });

    it('counts the orders of the shown list', async () => {
      await respond(pageOf([order(43, 'PLACED')], 0, 1));

      expect(page().querySelector('[data-total-orders]')?.textContent?.trim()).toBe(
        '1 pedido en curso',
      );
    });

    it('explains that the orders could not load and loads them again', async () => {
      fail(ACTIVE_URL, 500);
      await stable();

      expect(page().querySelector('[role="alert"]')?.textContent).toContain(
        'No pudimos cargar los pedidos',
      );

      button('Reintentar').click();
      await stable();
      await respond(pageOf([order(43, 'PLACED')]));

      expect(titles()).toEqual(['Pedido #43']);
      expect(document.activeElement).toBe(page().querySelector('h1'));
    });

    it('keeps the error in view while it loads again and asks only once', async () => {
      fail(ACTIVE_URL, 500);
      await stable();
      const retry = button('Reintentar');
      retry.focus();

      retry.click();
      await stable();
      retry.click();

      expect(page().querySelector('app-load-error')?.textContent).toContain(
        'No pudimos cargar los pedidos',
      );
      expect(page().querySelector('[appskeleton]')).toBeNull();
      expect(retry.textContent).toContain('Reintentando…');
      expect(document.activeElement).toBe(retry);
      await respond(pageOf([order(43, 'PLACED')]));

      expect(page().querySelector('app-load-error')).toBeNull();
      expect(titles()).toEqual(['Pedido #43']);
    });

    async function showFinished(result: Page<Order>): Promise<void> {
      await respond(pageOf([]));
      button('Terminados').click();
      await stable();
      await respond(result, FINISHED);
    }

    it('groups the orders in progress by status, the oldest first', async () => {
      await respond(
        pageOf([
          order(46, 'READY', '2026-11-08T15:20:00Z'),
          order(45, 'PLACED', '2026-11-08T15:10:00Z'),
          order(44, 'PLACED', '2026-11-08T15:05:00Z'),
          order(43, 'IN_PREPARATION', '2026-11-08T15:00:00Z'),
        ]),
      );

      const columns = Array.from(page().querySelectorAll('[data-column]'), (column) => ({
        heading: column.querySelector('h2')?.firstChild?.textContent?.trim(),
        count: column.querySelector('[data-column-count]')?.textContent?.trim(),
        orders: Array.from(column.querySelectorAll('h3'), (title) => title.textContent?.trim()),
      }));
      expect(columns).toEqual([
        { heading: 'Pendientes', count: '2', orders: ['Pedido #44', 'Pedido #45'] },
        { heading: 'Aceptados', count: '0', orders: [] },
        { heading: 'En preparación', count: '1', orders: ['Pedido #43'] },
        { heading: 'Listos', count: '1', orders: ['Pedido #46'] },
      ]);
      expect(text()).toContain('Ninguno por ahora');
      expect(page().querySelector('app-pagination')).toBeNull();
    });

    it('keeps retrying in view when the page it retries is empty now', async () => {
      const first = Array.from({ length: 20 }, (_, index) => order(100 + index, 'PICKED_UP'));
      await showFinished(pageOf(first, 0, 25));
      button('Siguiente').click();
      await stable();
      expectList(FINISHED, 1).flush(
        { status: 500, detail: 'Detalle del servidor' },
        { status: 500, statusText: 'Error' },
      );
      await stable();
      const retry = button('Reintentar');
      retry.focus();

      retry.click();
      await stable();
      expectList(FINISHED, 1).flush(pageOf([], 1, 5, 1));
      await stable();

      expect(retry.textContent).toContain('Reintentando…');
      expect(document.activeElement).toBe(retry);
      await respond(pageOf([order(43, 'PICKED_UP')]), FINISHED);

      expect(page().querySelector('app-load-error')).toBeNull();
      expect(titles()).toEqual(['Pedido #43']);
    });

    it('sends an owner without a restaurant to register it', async () => {
      fail(ACTIVE_URL, 404, 'restaurant.not_found');
      await stable();

      expect(TestBed.inject(Router).url).toBe('/mi-restaurante');
    });

    it('goes to another page of the finished orders keeping the current one in view', async () => {
      await showFinished(pageOf([order(43, 'PICKED_UP')], 0, 30));

      button('Siguiente').click();
      await stable();

      const request = expectList(FINISHED, 1);
      expect(page().querySelector('ul')?.getAttribute('aria-busy')).toBe('true');
      request.flush(pageOf([order(20, 'REJECTED')], 1, 30));
      await stable();

      expect(titles()).toEqual(['Pedido #20']);
      expect(text()).toContain('Página 2 de 2');
    });
  });

  describe('the steps of an order', () => {
    it('accepts an order, shows it as the backend answers and announces it', async () => {
      await respond(pageOf([order(43, 'PLACED'), order(42, 'PLACED')]));

      button('Aceptar', card(43)).click();
      await stable();
      expect(button('Aceptando…', card(43)).getAttribute('aria-disabled')).toBe('true');
      expect(button('Aceptar', card(42)).getAttribute('aria-disabled')).toBe('true');
      const request = httpTesting.expectOne(`${ORDERS_URL}/43/accept`);
      expect(request.request.method).toBe('POST');
      request.flush(order(43, 'ACCEPTED'));
      await stable();

      expect(card(43).querySelector('[data-status]')?.textContent?.trim()).toBe('Aceptado');
      expect(notice()?.querySelector('[role]')).toBeNull();
      expect(notice()?.textContent).toContain('Aceptaste el pedido #43.');
      expect(announced()).toEqual(['Aceptaste el pedido #43.']);
      expect(document.activeElement).toBe(button('Empezar a preparar', card(43)));
    });

    it('rejects an order with the reason the owner chose', async () => {
      await respond(pageOf([order(43, 'PLACED')]));

      button('Rechazar', card(43)).click();
      await stable();
      const tooBusy = card(43).querySelector<HTMLInputElement>('[data-reason="TOO_BUSY"]');
      expect(document.activeElement).toBe(card(43).querySelector('[data-reason="OUT_OF_STOCK"]'));
      expect(card(43).querySelector('app-confirm-panel')?.textContent).toContain(
        'Ana Rojas verá el motivo en su pedido.',
      );
      tooBusy?.click();
      await stable();
      button('Sí, rechazar', card(43)).click();
      await stable();
      const request = httpTesting.expectOne(`${ORDERS_URL}/43/reject`);
      expect(request.request.body).toEqual({ reason: 'TOO_BUSY' });
      request.flush({ ...order(43, 'REJECTED'), rejectionReason: 'TOO_BUSY' });
      await stable();

      expect(titles()).toEqual([]);
      expect(notice()?.textContent).toContain('Rechazaste el pedido #43.');
      expect(document.activeElement).toBe(page().querySelector('#column-PLACED'));
    });

    it('asks for a reason before rejecting and chooses none on its own', async () => {
      await respond(pageOf([order(43, 'PLACED')]));

      button('Rechazar', card(43)).click();
      await stable();
      expect(card(43).querySelectorAll('input[type="radio"]:checked')).toHaveLength(0);
      button('Sí, rechazar', card(43)).click();
      await stable();

      expect(card(43).querySelector('[role="alert"]')?.textContent?.trim()).toBe(
        'Elige un motivo.',
      );
      expect(document.activeElement).toBe(card(43).querySelector('[data-reason="OUT_OF_STOCK"]'));
      httpTesting.expectNone(`${ORDERS_URL}/43/reject`);
    });

    it('takes the focus to the next order of the column when one leaves the board', async () => {
      await respond(pageOf([order(43, 'READY'), order(44, 'READY')]));

      button('Entregar', card(43)).click();
      await stable();
      httpTesting.expectOne(`${ORDERS_URL}/43/mark-picked-up`).flush(order(43, 'PICKED_UP'));
      await stable();

      expect(titles()).toEqual(['Pedido #44']);
      expect(document.activeElement).toBe(button('Entregar', card(44)));
    });

    it.each([
      [
        'ACCEPTED',
        'Empezar a preparar',
        'start-preparing',
        'IN_PREPARATION',
        'Empezaste a preparar el pedido #43.',
      ],
      [
        'IN_PREPARATION',
        'Marcar listo',
        'mark-ready',
        'READY',
        'El pedido #43 está listo para retirar.',
      ],
      ['READY', 'Entregar', 'mark-picked-up', 'PICKED_UP', 'Entregaste el pedido #43.'],
    ] as const)(
      'moves an order in %s with "%s"',
      async (status, label, path, next, announcement) => {
        await respond(pageOf([order(43, status)]));

        button(label, card(43)).click();
        await stable();
        httpTesting.expectOne(`${ORDERS_URL}/43/${path}`).flush(order(43, next));
        await stable();

        expect(notice()?.textContent).toContain(announcement);
        expect(titles()).toEqual(next === 'PICKED_UP' ? [] : ['Pedido #43']);
      },
    );

    it('keeps a single question open across the orders', async () => {
      await respond(pageOf([order(43, 'PLACED'), order(44, 'PLACED')]));

      button('Rechazar', card(43)).click();
      await stable();
      button('Rechazar', card(44)).click();
      await stable();

      expect(page().querySelectorAll('app-confirm-panel')).toHaveLength(1);
      expect(card(44).querySelector('app-confirm-panel')).toBeTruthy();
      expect(button('Rechazar', card(43)).getAttribute('aria-expanded')).toBe('false');
      expect(document.activeElement).toBe(card(44).querySelector('[data-reason="OUT_OF_STOCK"]'));
    });

    it('closes the question when the list loads again', async () => {
      await respond(pageOf([order(43, 'PLACED')]));
      button('Rechazar', card(43)).click();
      await stable();

      button('Actualizar').click();
      await stable();
      await respond(pageOf([order(43, 'PLACED')]));

      expect(page().querySelector('app-confirm-panel')).toBeNull();
      expect(button('Rechazar', card(43)).getAttribute('aria-expanded')).toBe('false');
    });

    it('warns that the order changed and loads the list again', async () => {
      await respond(pageOf([order(43, 'PLACED')]));

      button('Aceptar', card(43)).click();
      await stable();
      fail(`${ORDERS_URL}/43/accept`, 409, 'order.invalid_transition');
      await stable();
      await respond(pageOf([]));

      expect(notice()?.textContent).toContain(
        'El pedido #43 cambió de estado. Actualizamos la lista.',
      );
      expect(text()).toContain('No tienes pedidos en curso');
    });

    it('keeps the order and the focus where they were when the step fails', async () => {
      await respond(pageOf([order(43, 'PLACED')]));
      const accept = button('Aceptar', card(43));
      accept.focus();

      accept.click();
      await stable();
      fail(`${ORDERS_URL}/43/accept`, 500);
      await stable();

      expect(notice()?.querySelector('[role="alert"]')).toBeTruthy();
      expect(notice()?.textContent).toContain('Detalle del servidor');
      expect(card(43).querySelector('[data-status]')?.textContent?.trim()).toBe('Pendiente');
      expect(document.activeElement).toBe(button('Aceptar', card(43)));
    });

    it('sends an owner whose restaurant disappeared to register it', async () => {
      await respond(pageOf([order(43, 'IN_PREPARATION')]));

      button('Marcar listo', card(43)).click();
      await stable();
      fail(`${ORDERS_URL}/43/mark-ready`, 404, 'restaurant.not_found');
      await stable();

      expect(TestBed.inject(Router).url).toBe('/mi-restaurante');
    });
  });
  describe('on a narrow screen', () => {
    function tab(status: OrderStatus): HTMLButtonElement {
      const found = page().querySelector<HTMLButtonElement>(`[data-tab="${status}"]`);
      if (!found) {
        throw new Error(`No tab for ${status}`);
      }
      return found;
    }

    function shownColumns(): string[] {
      return Array.from(page().querySelectorAll('[data-column]'))
        .filter((column) => !column.classList.contains('hidden'))
        .map((column) => column.querySelector('h2')?.firstChild?.textContent?.trim() ?? '');
    }

    beforeEach(() => screen.change(false));

    it('shows one status at a time, the pending ones first, with the count of each', async () => {
      await respond(
        pageOf([order(43, 'PLACED'), order(44, 'PLACED'), order(45, 'IN_PREPARATION')]),
      );

      expect(shownColumns()).toEqual(['Pendientes']);
      expect(tab('PLACED').getAttribute('aria-pressed')).toBe('true');
      expect(squeeze(tab('PLACED').textContent)).toBe('2 Pendientes');

      tab('IN_PREPARATION').click();
      await stable();

      expect(shownColumns()).toEqual(['En preparación']);
      expect(tab('IN_PREPARATION').getAttribute('aria-pressed')).toBe('true');
      expect(tab('PLACED').getAttribute('aria-pressed')).toBe('false');
    });

    it('stays on the tab after a step and takes the focus to the next order there', async () => {
      await respond(pageOf([order(43, 'PLACED'), order(44, 'PLACED')]));

      button('Aceptar', card(43)).click();
      await stable();
      httpTesting.expectOne(`${ORDERS_URL}/43/accept`).flush(order(43, 'ACCEPTED'));
      await stable();

      expect(shownColumns()).toEqual(['Pendientes']);
      expect(document.activeElement).toBe(button('Rechazar', card(44)));
    });

    it('takes the focus to the tab when its last order leaves', async () => {
      await respond(pageOf([order(43, 'PLACED')]));

      button('Aceptar', card(43)).click();
      await stable();
      httpTesting.expectOne(`${ORDERS_URL}/43/accept`).flush(order(43, 'ACCEPTED'));
      await stable();

      expect(document.activeElement).toBe(tab('PLACED'));
      expect(text()).toContain('Sin pedidos por aceptar.');
    });

    it('marks the pending tab when a new order arrives while another tab is open', async () => {
      await respond(pageOf([order(42, 'ACCEPTED')]));
      events.latest(EVENTS_URL).connect();
      tab('ACCEPTED').click();
      await stable();

      events.latest(EVENTS_URL).emit('order', { orderId: 43, status: 'PLACED' });
      await stable();
      await respond(pageOf([order(43, 'PLACED'), order(42, 'ACCEPTED')]));

      expect(shownColumns()).toEqual(['Aceptados']);
      expect(tab('PLACED').querySelector('[data-fresh-dot]')).toBeTruthy();
      expect(tab('PLACED').textContent).toContain('hay nuevos');

      tab('PLACED').click();
      await stable();

      expect(tab('PLACED').querySelector('[data-fresh-dot]')).toBeNull();
    });
  });

  describe('live', () => {
    function source() {
      return events.latest(EVENTS_URL);
    }

    async function hear(orderId: number, status: OrderStatus): Promise<void> {
      source().emit('order', { orderId, status });
      await stable();
    }

    function switchOfSound(): HTMLButtonElement {
      const found = page().querySelector<HTMLButtonElement>('[data-chime-switch]');
      if (!found) {
        throw new Error('No sound switch');
      }
      return found;
    }

    it('follows the orders of the restaurant and says it is live', async () => {
      await respond(pageOf([order(42, 'ACCEPTED')]));

      source().connect();
      await stable();

      expect(page().querySelector('[data-live]')?.textContent?.trim()).toBe('En vivo');
    });

    it('shows a new order as it arrives, rings, announces it and counts it in the tab', async () => {
      await respond(pageOf([order(42, 'ACCEPTED')]));
      source().connect();
      const accepted = button('Empezar a preparar', card(42));
      accepted.focus();

      await hear(43, 'PLACED');
      expect(page().querySelector('[appskeleton]')).toBeNull();
      expect(page().querySelector('[aria-busy="true"]')).toBeNull();
      await respond(pageOf([order(43, 'PLACED'), order(42, 'ACCEPTED')]));

      expect(titles()).toEqual(['Pedido #43', 'Pedido #42']);
      expect(card(43).querySelector('[data-fresh]')?.textContent?.trim()).toBe('Nuevo');
      expect(card(42).querySelector('[data-fresh]')).toBeNull();
      expect(chime.plays).toBe(1);
      expect(announced()).toEqual(['Nuevo pedido #43. Tienes 1 pendiente.']);
      expect(TestBed.inject(Title).getTitle()).toBe(`(1) ${TITLE}`);
      expect(document.activeElement).toBe(accepted);
    });

    it('stops marking an order as new once the owner accepts it', async () => {
      await respond(pageOf([]));
      await hear(43, 'PLACED');
      await respond(pageOf([order(43, 'PLACED')]));

      button('Aceptar', card(43)).click();
      await stable();
      httpTesting.expectOne(`${ORDERS_URL}/43/accept`).flush(order(43, 'ACCEPTED'));
      await stable();

      expect(card(43).querySelector('[data-fresh]')).toBeNull();
      expect(TestBed.inject(Title).getTitle()).toBe(TITLE);
    });

    it('ignores the news of a step the owner just took', async () => {
      await respond(pageOf([order(43, 'PLACED')]));
      button('Aceptar', card(43)).click();
      await stable();
      httpTesting.expectOne(`${ORDERS_URL}/43/accept`).flush(order(43, 'ACCEPTED'));
      await stable();

      await hear(43, 'ACCEPTED');

      httpTesting.expectNone(ACTIVE_URL);
    });

    it('waits for a step in progress before it loads the news', async () => {
      await respond(pageOf([order(43, 'PLACED')]));
      button('Aceptar', card(43)).click();
      await stable();

      await hear(44, 'PLACED');
      httpTesting.expectNone(ACTIVE_URL);
      httpTesting.expectOne(`${ORDERS_URL}/43/accept`).flush(order(43, 'ACCEPTED'));
      await stable();
      await respond(pageOf([order(44, 'PLACED'), order(43, 'ACCEPTED')]));

      expect(titles()).toEqual(['Pedido #44', 'Pedido #43']);
    });

    it('warns when the customer cancels a pending order', async () => {
      await respond(pageOf([order(43, 'PLACED')]));

      await hear(43, 'CANCELLED');
      await respond(pageOf([]));

      expect(notice()?.querySelector('[role="alert"]')?.textContent).toContain(
        'El cliente canceló el pedido #43.',
      );
      expect(text()).toContain('No tienes pedidos en curso');
      expect(TestBed.inject(Title).getTitle()).toBe(TITLE);
    });

    it('moves the focus to the next order of the column when the one it was on goes away', async () => {
      await respond(pageOf([order(43, 'PLACED'), order(44, 'PLACED'), order(45, 'ACCEPTED')]));
      button('Aceptar', card(43)).focus();

      await hear(43, 'CANCELLED');
      await respond(pageOf([order(44, 'PLACED'), order(45, 'ACCEPTED')]));

      expect(document.activeElement).toBe(button('Rechazar', card(44)));
    });

    it('marks, rings and announces the orders that arrived while it was disconnected', async () => {
      await respond(pageOf([order(43, 'PLACED')]));
      source().connect();

      source().drop();
      source().connect();
      await stable();
      await respond(pageOf([order(43, 'PLACED'), order(44, 'PLACED'), order(45, 'PLACED')]));

      expect(card(43).querySelector('[data-fresh]')).toBeNull();
      expect(card(44).querySelector('[data-fresh]')).toBeTruthy();
      expect(card(45).querySelector('[data-fresh]')).toBeTruthy();
      expect(chime.plays).toBe(1);
      expect(announced()).toEqual(['Llegaron 2 pedidos nuevos. Tienes 3 pendientes.']);
    });

    it('does not ring with the sound turned off', async () => {
      await respond(pageOf([]));
      switchOfSound().click();
      await stable();

      await hear(43, 'PLACED');
      await respond(pageOf([order(43, 'PLACED')]));

      expect(switchOfSound().getAttribute('aria-checked')).toBe('false');
      expect(chime.plays).toBe(0);
    });

    it('turns the sound off when the browser blocks it and lets the owner turn it on', async () => {
      chime.playable = false;
      await respond(pageOf([]));

      await hear(43, 'PLACED');
      await respond(pageOf([order(43, 'PLACED')]));

      expect(switchOfSound().getAttribute('aria-checked')).toBe('false');
      expect(page().querySelector('[data-chime-blocked]')?.textContent?.trim()).toBe(
        'Tu navegador silenció el sonido. Actívalo de nuevo.',
      );

      chime.playable = true;
      switchOfSound().click();
      await stable();

      expect(chime.unlocks).toBe(2);
      expect(switchOfSound().getAttribute('aria-checked')).toBe('true');
      expect(page().querySelector('[data-chime-blocked]')).toBeNull();
    });

    it('loads the board again when the server refuses the live channel', async () => {
      await respond(pageOf([order(43, 'PLACED')]));

      source().refuse();
      await stable();
      await respond(pageOf([order(44, 'PLACED'), order(43, 'PLACED')]));

      expect(titles()).toEqual(['Pedido #43', 'Pedido #44']);
    });

    it('loads the news again after a step that fails when they arrived meanwhile', async () => {
      await respond(pageOf([order(43, 'PLACED')]));
      await hear(44, 'PLACED');
      const news = expectList(IN_PROGRESS);
      button('Aceptar', card(43)).click();
      await stable();

      news.flush(pageOf([order(44, 'PLACED'), order(43, 'PLACED')]));
      await stable();
      expect(titles()).toEqual(['Pedido #43']);
      fail(`${ORDERS_URL}/43/accept`, 500);
      await stable();
      await respond(pageOf([order(44, 'PLACED'), order(43, 'PLACED')]));

      expect(titles()).toEqual(['Pedido #43', 'Pedido #44']);
    });

    it('keeps the board it has when the news cannot load', async () => {
      await respond(pageOf([order(43, 'PLACED')]));

      await hear(44, 'PLACED');
      expectList(IN_PROGRESS).flush({ status: 500 }, { status: 500, statusText: 'Error' });
      await stable();

      expect(titles()).toEqual(['Pedido #43']);
    });

    it('loads the board only once when the owner asks for the news that could not load', async () => {
      await respond(pageOf([order(43, 'PLACED')]));
      await hear(44, 'PLACED');
      expectList(IN_PROGRESS).flush({ status: 500 }, { status: 500, statusText: 'Error' });
      await stable();

      button('Actualizar').click();
      await stable();
      await respond(pageOf([order(44, 'PLACED'), order(43, 'PLACED')]));

      expect(titles()).toEqual(['Pedido #43', 'Pedido #44']);
      httpTesting.expectNone(ACTIVE_URL);
    });

    it('loads the board again when it reconnects', async () => {
      await respond(pageOf([order(43, 'PLACED')]));
      source().connect();

      source().drop();
      source().connect();
      await stable();
      await respond(pageOf([order(44, 'PLACED'), order(43, 'PLACED')]));

      expect(titles()).toEqual(['Pedido #43', 'Pedido #44']);
    });

    it('shows that it is reconnecting after a few seconds without connection', async () => {
      await respond(pageOf([]));
      source().connect();
      vi.useFakeTimers();
      try {
        source().drop();
        vi.advanceTimersByTime(INTERRUPTION_GRACE_MS);
        harness.fixture.detectChanges();

        expect(page().querySelector('[data-reconnecting]')?.textContent?.trim()).toBe(
          'Reconectando…',
        );
      } finally {
        vi.useRealTimers();
      }
    });
  });
  describe('the sound when the page opens', () => {
    it('starts turned off and says how to turn it on when the browser does not let it play yet', async () => {
      TestBed.resetTestingModule();
      events = new FakeEventSources();
      chime = new FakeChime();
      chime.playable = false;
      TestBed.configureTestingModule({
        providers: [
          { provide: OPEN_EVENT_SOURCE, useValue: events.open },
          { provide: NewOrderChime, useValue: chime },
          provideRouter([{ path: 'mi-restaurante/pedidos', component: OrdersPage }]),
          provideHttpClient(),
          provideHttpClientTesting(),
        ],
      });
      httpTesting = TestBed.inject(HttpTestingController);
      harness = await RouterTestingHarness.create('/mi-restaurante/pedidos');
      await respond(pageOf([]));

      const sound = page().querySelector('[data-chime-switch]');
      expect(sound?.getAttribute('aria-checked')).toBe('false');
      expect(page().querySelector('[data-chime-blocked] [role="alert"]')?.textContent?.trim()).toBe(
        'Toca el interruptor para activar el sonido.',
      );
      expect(sound?.getAttribute('aria-describedby')).toBe('chime-warning');
    });
  });
});
