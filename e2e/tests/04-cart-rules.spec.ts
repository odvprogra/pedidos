import { Page } from '@playwright/test';
import { expect, test } from '../support/fixtures';
import { Restaurant, openRestaurant, registerAccount } from '../support/seed';
import { findRestaurant, logIn } from '../support/ui';

interface TwoRestaurants {
  napoli: Restaurant;
  ito: Restaurant;
}

async function mixTwoRestaurants(page: Page): Promise<TwoRestaurants> {
  const napoli = await openRestaurant('Pizzería Napoli', [{ name: 'Pizza margarita', price: 70 }]);
  const ito = await openRestaurant('Sushi Ito', [{ name: 'Maki de salmón', price: 55 }]);
  await logIn(page, await registerAccount('Tomás Arce', 'CUSTOMER'));
  await findRestaurant(page, napoli.name);
  await page.getByRole('link', { name: `${napoli.name}, Abierto` }).click();
  await page.getByRole('button', { name: 'Agregar Pizza margarita al carrito' }).click();
  await expect(page.getByRole('group', { name: 'Cantidad de Pizza margarita' })).toContainText('1');
  await page.goto(`/restaurantes/${ito.id}`);
  await page.getByRole('button', { name: 'Agregar Maki de salmón al carrito' }).click();
  return { napoli, ito };
}

test('E2E 04 · the cart asks before mixing products of two restaurants', async ({ page }) => {
  const { napoli } = await mixTwoRestaurants(page);

  const question = page.getByRole('group', { name: `¿Vaciar tu carrito de ${napoli.name}?` });
  await expect(question).toBeVisible();
  await question.getByRole('button', { name: 'Mantener mi carrito' }).click();
  await expect(question).toHaveCount(0);

  await page.goto('/carrito');
  await expect(page.getByRole('link', { name: napoli.name })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Pizza margarita' })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Maki de salmón' })).toHaveCount(0);
});

test('E2E 04 · the cart starts again with the other restaurant when the customer agrees', async ({
  page,
}) => {
  const { napoli, ito } = await mixTwoRestaurants(page);

  const question = page.getByRole('group', { name: `¿Vaciar tu carrito de ${napoli.name}?` });
  await question.getByRole('button', { name: 'Vaciar y agregar' }).click();

  await page.goto('/carrito');
  await expect(page.getByRole('link', { name: ito.name })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Maki de salmón' })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Pizza margarita' })).toHaveCount(0);
});

test('E2E 04 · a sold-out product or a closed restaurant cannot be added', async ({ page }) => {
  const tambo = await openRestaurant('El Tambo', [
    { name: 'Chairo', price: 25 },
    { name: 'Fricasé', price: 40, available: false },
  ]);
  const closed = await openRestaurant('La Cueva', [{ name: 'Charque', price: 50 }], {
    open: false,
  });

  await page.goto(`/restaurantes/${tambo.id}`);
  await expect(page.getByRole('button', { name: 'Agregar Chairo al carrito' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Agregar Fricasé al carrito' })).toBeDisabled();
  await expect(page.getByRole('article', { name: /Fricasé/ })).toContainText('Agotado');

  await page.goto(`/restaurantes/${closed.id}`);
  await expect(page.getByText('Cerrado por ahora')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Agregar Charque al carrito' })).toBeDisabled();
});

test('E2E 04 · an empty cart cannot be confirmed', async ({ page }) => {
  await logIn(page, await registerAccount('Nina Paz', 'CUSTOMER'));

  await page.goto('/carrito');

  await expect(page.getByRole('heading', { name: 'Tu carrito está vacío' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirmar pedido' })).toHaveCount(0);
});
