import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { SessionStore } from '@core/auth/session-store';
import { FakeEventSources } from '@core/live/fake-event-sources';
import { OPEN_EVENT_SOURCE } from '@core/live/server-events';
import { Announcer } from '@shared/ui/live-region/announcer';
import { Header } from './header';

@Component({
  template: '<app-header />',
  imports: [Header],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Shell {}

const COUNT_URL = '/api/v1/restaurants/mine/orders?status=PLACED&page=0&size=1';
const EVENTS_URL = '/api/v1/restaurants/mine/orders/events';

describe('Header', () => {
  let harness: RouterTestingHarness;
  let httpTesting: HttpTestingController;
  let events: FakeEventSources;

  beforeEach(async () => {
    events = new FakeEventSources();
    TestBed.configureTestingModule({
      providers: [
        { provide: OPEN_EVENT_SOURCE, useValue: events.open },
        provideRouter([{ path: '**', component: Shell }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
    TestBed.inject(SessionStore).signIn({
      id: 3,
      name: 'Luis Pérez',
      email: 'luis@correo.com',
      role: 'OWNER',
      phone: null,
    });
    harness = await RouterTestingHarness.create('/mi-restaurante');
    httpTesting.expectOne(COUNT_URL).flush({ items: [], page: 0, size: 1, totalItems: 1 });
    await harness.fixture.whenStable();
  });

  afterEach(() => httpTesting.verify());

  function header(): HTMLElement {
    return harness.routeNativeElement as HTMLElement;
  }

  function current(): string[] {
    return Array.from(header().querySelectorAll('[aria-current="page"]'), (link) =>
      (link.textContent ?? '').replace(/\s+/g, ' ').trim(),
    );
  }

  async function newOrderArrives(pending: number): Promise<void> {
    events.latest(EVENTS_URL).emit('order', { orderId: 50 + pending, status: 'PLACED' });
    httpTesting.expectOne(COUNT_URL).flush({ items: [], page: 0, size: 1, totalItems: pending });
    await harness.fixture.whenStable();
  }

  function announced(): string[] {
    return TestBed.inject(Announcer)
      .shown()
      .map(({ message }) => message);
  }

  it('marks only the orders as the current page on the board of the owner', async () => {
    await harness.navigateByUrl('/mi-restaurante/pedidos');

    expect(current()).toHaveLength(1);
    expect(current()[0]).toContain('Pedidos');
  });

  it('takes the account to its page from the initial and the name', async () => {
    const account = header().querySelector<HTMLAnchorElement>('[data-account-link]');
    expect(account?.getAttribute('href')).toBe('/cuenta');
    expect(account?.textContent).toContain('Tu cuenta: Luis');

    await harness.navigateByUrl('/cuenta');

    expect(account?.getAttribute('aria-current')).toBe('page');
  });

  it('marks the restaurant on its other pages', async () => {
    await harness.navigateByUrl('/mi-restaurante/menu');

    expect(current()).toEqual(['Mi restaurante']);
  });

  it('announces a new order when the owner is away from the board', async () => {
    await harness.navigateByUrl('/mi-restaurante/menu');

    await newOrderArrives(2);

    expect(announced()).toEqual(['Nuevo pedido. Tienes 2 pendientes.']);
    expect(header().querySelector('[data-pending-count]')?.textContent?.trim()).toBe('2');
  });

  it('leaves the announcement to the board when the owner is on it', async () => {
    await harness.navigateByUrl('/mi-restaurante/pedidos');

    await newOrderArrives(2);

    expect(announced()).toEqual([]);
  });
});
