import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Account } from '@core/auth/account';
import { SessionStore } from '@core/auth/session-store';
import { Announcer } from '@shared/ui/live-region/announcer';
import { AccountPage } from './account-page';

@Component({ template: '', changeDetection: ChangeDetectionStrategy.OnPush })
class HomeStub {}

const LOG_OUT_URL = '/api/v1/auth/logout';
const PHONE_URL = '/api/v1/auth/me/phone';
const OWNER: Account = {
  id: 3,
  name: 'Luis Pérez',
  email: 'luis@correo.com',
  role: 'OWNER',
  phone: null,
};
const ANA: Account = {
  id: 7,
  name: 'Ana Rojas',
  email: 'ana@correo.com',
  role: 'CUSTOMER',
  phone: null,
};

describe('AccountPage', () => {
  let harness: RouterTestingHarness;
  let httpTesting: HttpTestingController;

  async function open(account: Account): Promise<void> {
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
    TestBed.inject(SessionStore).signIn(account);
    harness = await RouterTestingHarness.create('/cuenta');
  }

  afterEach(() => httpTesting.verify());

  function page(): HTMLElement {
    return harness.routeNativeElement as HTMLElement;
  }

  function buttonNamed(name: string): HTMLButtonElement {
    const found = [...page().querySelectorAll<HTMLButtonElement>('button')].find((button) =>
      button.textContent?.replace(/\s+/g, ' ').trim().startsWith(name),
    );
    if (!found) {
      throw new Error(`No button ${name}`);
    }
    return found;
  }

  function phoneInput(): HTMLInputElement {
    const found = page().querySelector<HTMLInputElement>('#phone');
    if (!found) {
      throw new Error('No phone field');
    }
    return found;
  }

  async function type(value: string): Promise<void> {
    phoneInput().value = value;
    phoneInput().dispatchEvent(new Event('input'));
    phoneInput().dispatchEvent(new Event('blur'));
    await harness.fixture.whenStable();
  }

  describe('for an owner', () => {
    beforeEach(() => open(OWNER));

    it('shows who is logged in and with which role, without a phone to fill in', () => {
      expect(page().querySelector('h1')?.textContent?.trim()).toBe('Tu cuenta');
      expect(page().querySelector('[data-account-name]')?.textContent?.trim()).toBe('Luis Pérez');
      expect(page().textContent).toContain('luis@correo.com');
      expect(page().querySelector('[data-account-role]')?.textContent?.trim()).toBe(
        'Dueño de restaurante',
      );
      expect(page().querySelector('[data-phone-row]')).toBeNull();
    });

    it('takes the focus to its title when it opens from another page', async () => {
      await harness.navigateByUrl('/');
      await harness.navigateByUrl('/cuenta');

      expect(document.activeElement).toBe(page().querySelector('h1'));
    });

    it('logs out once, even when tapped twice, and goes to the start', async () => {
      buttonNamed('Cerrar sesión').click();
      buttonNamed('Cerrar sesión').click();
      await harness.fixture.whenStable();

      expect(buttonNamed('Cerrando sesión…').getAttribute('aria-disabled')).toBe('true');
      httpTesting.expectOne(LOG_OUT_URL).flush(null);
      await harness.fixture.whenStable();

      expect(TestBed.inject(SessionStore).status()).toBe('anonymous');
      expect(TestBed.inject(Router).url).toBe('/');
    });

    it('says so when it could not log out and keeps the session', async () => {
      buttonNamed('Cerrar sesión').click();
      await harness.fixture.whenStable();
      httpTesting.expectOne(LOG_OUT_URL).flush(null, { status: 500, statusText: 'Error' });
      await harness.fixture.whenStable();

      expect(page().querySelector('[role="alert"]')?.textContent).toContain(
        'No pudimos cerrar la sesión. Intenta de nuevo.',
      );
      expect(TestBed.inject(SessionStore).status()).toBe('authenticated');
      expect(buttonNamed('Cerrar sesión')).toBeTruthy();
    });
  });

  describe('for a customer', () => {
    it('asks for the phone the restaurant needs when there is none', async () => {
      await open(ANA);

      expect(page().querySelector('[data-phone]')?.textContent?.trim()).toBe(
        'Todavía no lo agregaste',
      );
      expect(page().querySelector('[data-phone-row]')?.textContent).toContain(
        'Lo necesitas para hacer pedidos.',
      );
      expect(buttonNamed('Agregar').textContent).toContain('teléfono');
    });

    it('shows the saved phone so it is easy to read', async () => {
      await open({ ...ANA, phone: '+59171234567' });

      expect(page().querySelector('[data-phone]')?.textContent?.trim()).toBe('+591 7123 4567');
      expect(buttonNamed('Cambiar')).toBeTruthy();
    });

    it('saves the phone, updates the session and gives the focus back to the button', async () => {
      await open(ANA);
      buttonNamed('Agregar').click();
      await harness.fixture.whenStable();
      expect(document.activeElement).toBe(phoneInput());

      await type('+591 712-34567');
      const save = buttonNamed('Guardar teléfono');
      save.click();
      save.click();
      await harness.fixture.whenStable();

      const request = httpTesting.expectOne(PHONE_URL);
      expect(request.request.method).toBe('PUT');
      expect(request.request.body).toEqual({ phone: '+591 712-34567' });
      expect(save.textContent).toContain('Guardando…');
      expect(save.getAttribute('aria-disabled')).toBe('true');
      request.flush({ ...ANA, phone: '+59171234567' });
      await harness.fixture.whenStable();

      expect(TestBed.inject(SessionStore).account()?.phone).toBe('+59171234567');
      expect(page().querySelector('[data-phone]')?.textContent?.trim()).toBe('+591 7123 4567');
      expect(
        TestBed.inject(Announcer)
          .shown()
          .map(({ message }) => message),
      ).toEqual(['Guardamos tu teléfono.']);
      expect(document.activeElement).toBe(buttonNamed('Cambiar'));
    });

    it('does not send a phone that is not 7 to 15 digits', async () => {
      await open(ANA);
      buttonNamed('Agregar').click();
      await harness.fixture.whenStable();

      await type('123');
      buttonNamed('Guardar teléfono').click();
      await harness.fixture.whenStable();

      expect(page().querySelector('#phone-message')?.textContent?.trim()).toBe(
        'Escribe un teléfono de 7 a 15 dígitos, como 7123 4567.',
      );
      expect(phoneInput().getAttribute('aria-invalid')).toBe('true');
      expect(document.activeElement).toBe(phoneInput());
      httpTesting.expectNone(PHONE_URL);
    });

    it('shows the phone the account refused under the field', async () => {
      await open(ANA);
      buttonNamed('Agregar').click();
      await harness.fixture.whenStable();
      await type('7123456789');
      buttonNamed('Guardar teléfono').click();
      await harness.fixture.whenStable();

      httpTesting
        .expectOne(PHONE_URL)
        .flush(
          { status: 422, detail: 'El teléfono no vale', code: 'identity.invalid_phone' },
          { status: 422, statusText: 'Unprocessable Content' },
        );
      await harness.fixture.whenStable();

      expect(page().querySelector('#phone-message')?.textContent?.trim()).toBe(
        'Escribe un teléfono de 7 a 15 dígitos, como 7123 4567.',
      );
      expect(document.activeElement).toBe(phoneInput());
    });

    it('explains any other failure and keeps what was typed', async () => {
      await open(ANA);
      buttonNamed('Agregar').click();
      await harness.fixture.whenStable();
      await type('71234567');
      buttonNamed('Guardar teléfono').click();
      await harness.fixture.whenStable();

      httpTesting.expectOne(PHONE_URL).flush(null, { status: 0, statusText: 'Unknown Error' });
      await harness.fixture.whenStable();

      expect(page().querySelector('[role="alert"]')?.textContent).toContain('No hay conexión.');
      expect(phoneInput().value).toBe('71234567');
    });

    it('closes the form with Escape and gives the focus back to the button', async () => {
      await open({ ...ANA, phone: '71234567' });
      buttonNamed('Cambiar').click();
      await harness.fixture.whenStable();
      expect(phoneInput().value).toBe('7123 4567');

      phoneInput().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await harness.fixture.whenStable();

      expect(page().querySelector('#phone')).toBeNull();
      expect(document.activeElement).toBe(buttonNamed('Cambiar'));
    });
  });
});
