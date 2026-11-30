import { Browser, Page, expect, test } from '@playwright/test';
import { Account, openRestaurant, placeOrder, registerAccount } from '../support/seed';
import { logIn } from '../support/ui';

async function signedIn(browser: Browser, account: Account): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await logIn(page, account);
  return page;
}

test('E2E 07 · the restaurant knows who to hand the order to and tells why it rejects it', async ({
  browser,
}) => {
  const restaurant = await openRestaurant('El Tambo', [{ name: 'Pique macho', price: 60 }]);
  const customerAccount = await registerAccount('Julia Rocha', 'CUSTOMER', { phone: '76543210' });
  const orderId = await placeOrder(customerAccount, restaurant, { 'Pique macho': 1 }, 'Sin locoto');
  const customer = await signedIn(browser, customerAccount);
  await customer.goto(`/pedidos/${orderId}`);
  const directions = customer.getByRole('link', { name: /^Cómo llegar/ });
  await expect(directions).toHaveAttribute(
    'href',
    'https://www.google.com/maps/search/?api=1&query=El%20Tambo%2C%20Calle%20Sucre%20245',
  );
  await expect(directions).toHaveAttribute('target', '_blank');

  const owner = await signedIn(browser, restaurant.owner);
  await owner
    .getByRole('main')
    .getByRole('link', { name: /^Pedidos/ })
    .click();
  const order = owner.getByRole('article', { name: `Pedido #${orderId}` });
  await expect(order.locator('[data-customer-name]')).toHaveText('Julia Rocha');
  await expect(
    order.getByRole('link', { name: 'Llamar a Julia Rocha al 7654 3210' }),
  ).toHaveAttribute('href', 'tel:76543210');
  await expect(order.locator('[data-note]')).toHaveText('Nota: Sin locoto');

  await order.getByRole('button', { name: `Rechazar el pedido #${orderId}` }).click();
  await order.getByRole('button', { name: 'Sí, rechazar' }).click();
  await expect(order.getByRole('alert')).toHaveText('Elige un motivo.');
  await order.getByRole('radio', { name: 'Se agotó un producto' }).check();
  await order.getByRole('button', { name: 'Sí, rechazar' }).click();
  await expect(
    owner.getByRole('main').getByText(`Rechazaste el pedido #${orderId}.`),
  ).toBeVisible();

  await expect(customer.locator('[data-rejection-reason]')).toHaveText(
    'Motivo: Se agotó un producto.',
  );
  await expect(customer.getByRole('link', { name: /^Cómo llegar/ })).toHaveCount(0);
});

test('E2E 07 · the customer saves the phone in the account', async ({ page }) => {
  const customer = await registerAccount('Omar Paz', 'CUSTOMER', { phone: null });

  await logIn(page, customer);
  await page.goto('/cuenta');
  await expect(page.locator('[data-phone]')).toHaveText('Todavía no lo agregaste');
  await page.getByRole('button', { name: 'Agregar teléfono' }).click();
  await page.getByLabel('Teléfono').fill('7123 45');
  await page.getByRole('button', { name: 'Guardar teléfono' }).click();
  await expect(page.locator('#phone-message')).toHaveText(
    'Escribe un teléfono de 7 a 15 dígitos, como 7123 4567.',
  );
  await page.getByLabel('Teléfono').fill('7123 4567');
  await page.getByRole('button', { name: 'Guardar teléfono' }).click();

  await expect(page.getByRole('main').getByText('Guardamos tu teléfono.')).toBeVisible();
  await expect(page.locator('[data-phone]')).toHaveText('7123 4567');
});
