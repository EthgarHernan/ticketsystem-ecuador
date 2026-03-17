import { test, expect } from '@playwright/test';

const FRONTEND_URL = 'http://localhost:3000';
const BACKEND_URL = 'http://localhost:3001/api/v1';
const ADMIN_EMAIL = 'admin@tudominio.com';
const ADMIN_PASSWORD = 'CambiarAhora123!';

async function getAdminSession() {
  const response = await fetch(`${BACKEND_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  return response.json();
}

async function setSession(page, session) {
  await page.addInitScript((data) => {
    localStorage.setItem('accessToken', data.accessToken);
    localStorage.setItem('refreshToken', data.refreshToken);
    localStorage.setItem('party', JSON.stringify(data.party));
    localStorage.setItem('roles', JSON.stringify(data.roles || []));
    localStorage.setItem('permissions', JSON.stringify(data.permissions || []));
    localStorage.setItem('redirectTo', data.redirectTo || '/admin');
  }, session);
}

test.describe('Admin panel verification', () => {
  test('bad login shows backend error banner', async ({ page }) => {
    await page.goto(`${FRONTEND_URL}/login`);
    await page.getByLabel(/correo electronico/i).fill(ADMIN_EMAIL);
    await page.getByLabel(/contrasena/i).fill('Incorrecta123');
    await page.getByRole('button', { name: /ingresar/i }).click();
    await expect(page.getByText(/email o contrasena incorrectos/i)).toBeVisible();
    await expect(page.getByText(/verifica tus datos e intenta de nuevo/i)).toBeVisible();
  });

  test('admin session can load admin and accounting areas', async ({ page }) => {
    const session = await getAdminSession();
    await setSession(page, session);
    await page.goto(`${FRONTEND_URL}/admin`);
    await expect(page.getByRole('heading', { name: /dashboard/i })).toBeVisible();

    await page.getByRole('link', { name: /eventos/i }).click();
    await expect(page).toHaveURL(/\/admin\/eventos$/);
    await expect(page.getByRole('button', { name: /nuevo evento/i })).toBeVisible();

    await page.getByRole('link', { name: /ordenes/i }).click();
    await expect(page).toHaveURL(/\/admin\/ordenes$/);
    await expect(page.getByRole('heading', { name: /ordenes/i })).toBeVisible();

    await page.getByRole('link', { name: /transferencias/i }).click();
    await expect(page).toHaveURL(/\/admin\/transferencias$/);
    await expect(page.getByText(/selecciona una transferencia/i)).toBeVisible();

    await page.getByRole('link', { name: /usuarios/i }).click();
    await expect(page).toHaveURL(/\/admin\/usuarios$/);
    await expect(page.getByRole('heading', { name: /usuarios/i })).toBeVisible();

    await page.getByRole('link', { name: /auditoria/i }).click();
    await expect(page).toHaveURL(/\/admin\/auditoria$/);
    await expect(page.getByRole('heading', { name: /auditoria/i })).toBeVisible();

    await page.getByRole('link', { name: /configuracion/i }).click();
    await expect(page).toHaveURL(/\/admin\/configuracion$/);
    await expect(page.getByRole('heading', { name: /configuracion/i })).toBeVisible();

    await page.getByRole('link', { name: /catalogo errores/i }).click();
    await expect(page).toHaveURL(/\/admin\/errores$/);
    await expect(page.getByRole('heading', { name: /catalogo de errores/i })).toBeVisible();

    await page.goto(`${FRONTEND_URL}/accounting`);
    await expect(page.getByRole('heading', { name: /dashboard contable/i })).toBeVisible();
    await expect(page.getByText(/ventas hoy/i)).toBeVisible();
    await expect(page.getByText(/facturas autorizadas/i)).toBeVisible();
  });

  test('unauthenticated settings redirects to login', async ({ page }) => {
    await page.goto(`${FRONTEND_URL}/admin/configuracion`);
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: /iniciar sesion/i })).toBeVisible();
  });

  test('event and user forms react correctly', async ({ page }) => {
    const session = await getAdminSession();
    await setSession(page, session);

    await page.goto(`${FRONTEND_URL}/admin/eventos/nuevo`);
    await page.getByLabel(/^nombre$/i).fill('Concierto QA');
    await page.getByRole('button', { name: /lugar y fechas/i }).click();
    await page.locator('select').first().selectOption({ index: 1 });
    await page.getByRole('button', { name: /pagos/i }).click();
    await page.getByRole('button', { name: /^transfer$/i }).click();
    await expect(page.getByText(/datos bancarios para transferencia/i)).toBeVisible();

    await page.goto(`${FRONTEND_URL}/admin/usuarios/nuevo`);
    await page.locator('select').nth(1).selectOption('CASHIER');
    await expect(page.getByLabel(/ventanilla asignada/i)).toBeVisible();
  });

  test('settings preview, audit modal, error modal, and mobile shell work', async ({ page }) => {
    const session = await getAdminSession();
    await setSession(page, session);

    await page.goto(`${FRONTEND_URL}/admin/configuracion`);
    await page.getByRole('button', { name: /apariencia/i }).click();
    const before = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim());
    await page.locator('input[type="color"]').first().fill('#123456');
    const after = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim());
    expect(before).not.toBe(after);
    expect(after.toLowerCase()).toBe('#123456');

    await page.goto(`${FRONTEND_URL}/admin/auditoria`);
    const firstRow = page.locator('tbody tr').first();
    await expect(firstRow).toBeVisible();
    await firstRow.click();
    await expect(page.getByText(/requestid/i)).toBeVisible();

    await page.goto(`${FRONTEND_URL}/admin/errores`);
    await page.getByRole('button', { name: /editar/i }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByLabel(/mensaje para el usuario/i)).toBeVisible();

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`${FRONTEND_URL}/admin`);
    const menuButton = page.locator('header button').first();
    await expect(menuButton).toBeVisible();
    await menuButton.click();
    await expect(page.getByText(/panel administrativo/i)).toBeVisible();
  });
});



