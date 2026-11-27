import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { SessionStore } from '@core/auth/session-store';
import { AccountPage } from './account-page';

@Component({ template: '', changeDetection: ChangeDetectionStrategy.OnPush })
class HomeStub {}

const LOG_OUT_URL = '/api/v1/auth/logout';

describe('AccountPage', () => {
  let harness: RouterTestingHarness;
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: '', component: HomeStub },
          { path: 'cuenta', component: AccountPage },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
    TestBed.inject(SessionStore).signIn({
      id: 7,
      name: 'Ana Rojas',
      email: 'ana@correo.com',
      role: 'OWNER',
    });
    harness = await RouterTestingHarness.create('/cuenta');
  });

  afterEach(() => httpTesting.verify());

  function page(): HTMLElement {
    return harness.routeNativeElement as HTMLElement;
  }

  function logOutButton(): HTMLButtonElement {
    const found = page().querySelector<HTMLButtonElement>('button');
    if (!found) {
      throw new Error('No log out button');
    }
    return found;
  }

  it('shows who is logged in and with which role', () => {
    expect(page().querySelector('h1')?.textContent?.trim()).toBe('Tu cuenta');
    expect(page().querySelector('[data-account-name]')?.textContent?.trim()).toBe('Ana Rojas');
    expect(page().textContent).toContain('ana@correo.com');
    expect(page().querySelector('[data-account-role]')?.textContent?.trim()).toBe(
      'Dueño de restaurante',
    );
  });

  it('takes the focus to its title when it opens from another page', async () => {
    await harness.navigateByUrl('/');
    await harness.navigateByUrl('/cuenta');

    expect(document.activeElement).toBe(page().querySelector('h1'));
  });

  it('logs out once, even when tapped twice, and goes to the start', async () => {
    logOutButton().click();
    logOutButton().click();
    await harness.fixture.whenStable();

    expect(logOutButton().textContent).toContain('Cerrando sesión…');
    expect(logOutButton().getAttribute('aria-disabled')).toBe('true');
    httpTesting.expectOne(LOG_OUT_URL).flush(null);
    await harness.fixture.whenStable();

    expect(TestBed.inject(SessionStore).status()).toBe('anonymous');
    expect(TestBed.inject(Router).url).toBe('/');
  });

  it('says so when it could not log out and keeps the session', async () => {
    logOutButton().click();
    await harness.fixture.whenStable();
    httpTesting.expectOne(LOG_OUT_URL).flush(null, { status: 500, statusText: 'Error' });
    await harness.fixture.whenStable();

    expect(page().querySelector('[role="alert"]')?.textContent).toContain(
      'No pudimos cerrar la sesión. Intenta de nuevo.',
    );
    expect(TestBed.inject(SessionStore).status()).toBe('authenticated');
    expect(logOutButton().textContent).toContain('Cerrar sesión');
  });
});
