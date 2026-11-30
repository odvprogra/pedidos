import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Account, Role } from '@core/auth/account';
import { SessionStore } from '@core/auth/session-store';
import { CartStore } from '@core/cart/cart-store';
import { FakeEventSources } from '@core/live/fake-event-sources';
import { OPEN_EVENT_SOURCE } from '@core/live/server-events';
import { PendingOrders } from '@core/orders/pending-orders';
import { TabBar } from './tab-bar';

@Component({
  template: '<app-tab-bar />',
  imports: [TabBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Shell {}

const COUNT_URL = '/api/v1/restaurants/mine/orders?status=PLACED&page=0&size=1';

function accountOf(role: Role): Account {
  return { id: 1, name: 'Ana Rojas', email: 'ana@correo.com', role, phone: null };
}

describe('TabBar', () => {
  let harness: RouterTestingHarness;
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        { provide: OPEN_EVENT_SOURCE, useValue: new FakeEventSources().open },
        provideRouter([{ path: '**', component: Shell }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create('/restaurantes');
  });

  afterEach(() => {
    httpTesting.verify();
    localStorage.clear();
  });

  function bar(): HTMLElement | null {
    return (harness.routeNativeElement as HTMLElement).querySelector('nav[aria-label="Principal"]');
  }

  function tabs(): string[] {
    return Array.from(bar()?.querySelectorAll('a') ?? [], (link) =>
      (link.textContent ?? '').replace(/\s+/g, ' ').trim(),
    );
  }

  async function signIn(role: Role): Promise<void> {
    TestBed.inject(SessionStore).signIn(accountOf(role));
    await harness.fixture.whenStable();
  }

  it('shows nothing while it does not know who is there', () => {
    expect(bar()).toBeNull();
  });

  it('lets a visitor browse, see the cart and log in', async () => {
    TestBed.inject(SessionStore).clear();
    await harness.fixture.whenStable();

    expect(tabs()).toEqual(['Restaurantes', 'Carrito', 'Ingresar']);
  });

  it('gives each role its own sections and always the account', async () => {
    await signIn('CUSTOMER');
    expect(tabs()).toEqual(['Restaurantes', 'Carrito', 'Mis pedidos', 'Cuenta']);

    await signIn('ADMIN');
    expect(tabs()).toEqual(['Cuentas', 'Restaurantes', 'Pedidos', 'Cuenta']);
  });

  it('marks the section that is open', async () => {
    await signIn('CUSTOMER');

    const current = bar()?.querySelector('[aria-current="page"]');
    expect(current?.textContent?.trim()).toBe('Restaurantes');
  });

  it('counts the products in the cart', async () => {
    TestBed.inject(SessionStore).clear();
    TestBed.inject(CartStore).add(
      { id: 4, name: 'La Casona', address: 'Calle Sucre 245' },
      { id: 10, name: 'Silpancho', price: 40 },
    );
    TestBed.inject(CartStore).add(
      { id: 4, name: 'La Casona', address: 'Calle Sucre 245' },
      { id: 10, name: 'Silpancho', price: 40 },
    );
    await harness.fixture.whenStable();

    const cart = bar()?.querySelector('[data-tab-link="cart"]');
    expect(cart?.querySelector('[data-tab-badge]')?.textContent?.trim()).toBe('2');
    expect(cart?.textContent).toContain('Carrito, 2 productos');
  });

  it('counts the pending orders of an owner', async () => {
    await signIn('OWNER');
    TestBed.inject(PendingOrders).watch();
    httpTesting.expectOne(COUNT_URL).flush({ items: [], page: 0, size: 1, totalItems: 3 });
    await harness.fixture.whenStable();

    expect(tabs()[0]).toContain('Pedidos');
    const orders = bar()?.querySelector('[data-tab-link="bell"]');
    expect(orders?.querySelector('[data-tab-badge]')?.textContent?.trim()).toBe('3');
    expect(orders?.textContent).toContain('Pedidos, 3 pendientes');
  });
});
