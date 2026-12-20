import { test, expect } from '@playwright/test';

const apps = [
  {
    name: 'web',
    url: 'http://127.0.0.1:4300',
    context: 'Back Office',
    arabicContext: 'المكتب الخلفي',
  },
  {
    name: 'kitchen-display',
    url: 'http://127.0.0.1:4320',
    context: 'Cuisine',
    arabicContext: 'شاشة المطبخ',
  },
] as const;

for (const app of apps) {
  test(`${app.name} shell renders with tokens and language switch`, async ({
    page,
  }) => {
    await page.goto(app.url);

    await expect(page.locator('.app-brand')).toContainText('POS Platform');
    await expect(page.locator('.app-context')).toContainText(app.context);
    await expect(page.getByRole('group', { name: 'Langue' })).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Français' }),
    ).toHaveAttribute('aria-pressed', 'true');
  });
}

test('redirects unauthenticated back-office users to login', async ({
  page,
}) => {
  await page.goto('http://127.0.0.1:4300/admin/users');

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator('.login-card')).toBeVisible();
});

test('redirects unauthenticated catalog users to login', async ({ page }) => {
  await page.goto('http://127.0.0.1:4300/admin/products');

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator('.login-card')).toBeVisible();
});

test('redirects unauthenticated sales users to login', async ({ page }) => {
  await page.goto('http://127.0.0.1:4300/admin/sales');

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator('.login-card')).toBeVisible();
});

test('redirects unauthenticated report users to login', async ({ page }) => {
  await page.goto('http://127.0.0.1:4300/admin/reports/daily-sales');

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator('.login-card')).toBeVisible();
});

test('redirects unauthenticated inventory users to login', async ({ page }) => {
  await page.goto('http://127.0.0.1:4300/admin/inventory');

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator('.login-card')).toBeVisible();
});

test('redirects unauthenticated receipt users to login', async ({ page }) => {
  await page.goto('http://127.0.0.1:4300/admin/receipts/sale-1');

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator('.login-card')).toBeVisible();
});

test('redirects unauthenticated licensing users to login', async ({ page }) => {
  await page.goto('http://127.0.0.1:4300/admin/licensing');

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator('.login-card')).toBeVisible();
});

test('redirects unauthenticated POS users to login', async ({ page }) => {
  await page.goto('http://127.0.0.1:4310/pos');

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator('.login-card')).toBeVisible();
});

test('POS login offers PIN quick sign-in', async ({ page }) => {
  await page.goto('http://127.0.0.1:4310/login');

  await page.getByRole('button', { name: 'PIN' }).click();

  await expect(page.locator('input[name="pin"]')).toBeVisible();
  await expect(page.locator('input[name="password"]')).toHaveCount(0);
});

test('switches the back office shell to Arabic and RTL', async ({ page }) => {
  await page.goto('http://127.0.0.1:4300');

  await page.getByRole('button', { name: 'العربية' }).click();

  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('.app-context')).toContainText('المكتب الخلفي');
  await expect(page.getByRole('button', { name: 'العربية' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});
