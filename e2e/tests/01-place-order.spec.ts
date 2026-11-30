import { FRONTEND_URL } from '../support/environment';
import { expect, test } from '../support/fixtures';
import { openRestaurant, registerAccount } from '../support/seed';
import { findRestaurant, logIn, money } from '../support/ui';

test('E2E 01 · a customer places an order from the menu to the confirmation', async ({ page }) => {
  const restaurant = await openRestaurant('La Casona', [
    { name: 'Silpancho', price: 45 },
    { name: 'Limonada', price: 10.5 },
  ]);
  const customer = await registerAccount('Ana Rojas', 'CUSTOMER', { phone: null });

  await logIn(page, customer);
  await findRestaurant(page, restaurant.name);
  await page.getByRole('link', { name: `${restaurant.name}, Abierto` }).click();
  await expect(page.getByRole('heading', { level: 1, name: restaurant.name })).toBeVisible();

  await page.getByRole('button', { name: 'Agregar Silpancho al carrito' }).click();
  await page.getByRole('button', { name: 'Agregar Limonada al carrito' }).click();
  await page.getByRole('link', { name: /^Ver carrito/ }).click();
  await expect(page).toHaveURL(/\/carrito$/);

  const lemonade = page.getByRole('article', { name: 'Limonada' });
  const lemonadeQuantity = lemonade.getByRole('group', { name: 'Cantidad de Limonada' });
  await lemonadeQuantity.getByRole('button', { name: 'Una unidad más' }).click();
  await lemonadeQuantity.getByRole('button', { name: 'Una unidad más' }).click();
  await lemonadeQuantity.getByRole('button', { name: 'Una unidad menos' }).click();

  await expect(lemonadeQuantity).toContainText('2');
  await expect(lemonade).toContainText(money('10,50'));
  await expect(lemonade).toContainText(money('21,00'));
  await expect(page.getByRole('article', { name: 'Silpancho' })).toContainText(money('45,00'));
  const summary = page.getByRole('complementary', { name: 'Resumen' });
  await expect(summary).toContainText('Productos3');
  await expect(summary).toContainText(/Total\s*Bs\s66,00/);

  await page.getByLabel('Nota para el local (opcional)').fill('Sin cebolla, por favor');
  await page.getByRole('button', { name: 'Confirmar pedido' }).click();
  await expect(page.getByLabel('Tu teléfono')).toBeFocused();
  await page.getByLabel('Tu teléfono').fill('+591 712-34567');
  await page.getByRole('button', { name: 'Confirmar pedido' }).click();

  await expect(page.getByRole('heading', { level: 1, name: '¡Pedido confirmado!' })).toBeVisible();
  await expect(page.locator('[data-order-note]')).toContainText('Sin cebolla, por favor');
  const placed = page.getByRole('heading', { name: /^Pedido #\d+$/ });
  await expect(placed).toBeVisible();
  await expect(page.locator('[data-total]')).toHaveText(money('66,00'));
  await expect(page.locator('[data-status]')).toHaveText('Pendiente');
  const account = await customer.api.get<{ phone: string }>('/api/v1/auth/me');
  expect(account.phone).toBe('+59171234567');
});

test('E2E 01 · the restaurants show their category, logo and status, and the menu its photos', async ({
  page,
}) => {
  const logo = `${FRONTEND_URL}/favicon.ico`;
  const pollos = await openRestaurant(
    'Pollos Copacabana',
    [{ name: 'Cuarto de pollo', price: 35, imageUrl: logo }],
    {
      category: 'CHICKEN',
      imageUrl: logo,
    },
  );
  const roma = await openRestaurant('Pizzería Roma', [{ name: 'Pizza napolitana', price: 60 }], {
    category: 'PIZZA',
    open: false,
  });

  await page.goto('/restaurantes');

  await findRestaurant(page, roma.name);
  const romaLink = page.getByRole('link', { name: `${roma.name}, Cerrado` });
  await expect(romaLink.locator('[data-category]')).toHaveText('Pizzas');
  await expect(romaLink.locator('[data-logo] img')).toHaveCount(0);
  await expect(romaLink.locator('[data-initial]')).toContainText('P');

  await findRestaurant(page, pollos.name);
  const pollosLink = page.getByRole('link', { name: `${pollos.name}, Abierto` });
  await expect(pollosLink.locator('[data-category]')).toHaveText('Pollos');
  await expect(pollosLink.locator('[data-logo] img')).toHaveAttribute('src', logo);

  await pollosLink.click();

  await expect(page.locator('[data-category]')).toHaveText('Pollos');
  const product = page.getByRole('article', { name: 'Cuarto de pollo' });
  await expect(product.locator('[data-image] img')).toHaveAttribute('src', logo);
});
