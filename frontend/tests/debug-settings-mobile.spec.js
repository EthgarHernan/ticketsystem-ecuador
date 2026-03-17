import { test, expect } from '@playwright/test';

const FRONTEND_URL = 'http://localhost:3000';
const BACKEND_URL = 'http://localhost:3001/api/v1';

async function getAdminSession() {
  const response = await fetch(`${BACKEND_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@tudominio.com', password: 'CambiarAhora123!' }),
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
  }, session);
}

test('debug settings and mobile', async ({ page }) => {
  const session = await getAdminSession();
  await setSession(page, session);

  await page.goto(`${FRONTEND_URL}/admin/configuracion`);
  await page.getByRole('button', { name: /apariencia/i }).click();
  const before = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim());
  await page.locator('input[type="color"]').first().fill('#123456');
  const after = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim());
  console.log('COLOR_BEFORE:', before);
  console.log('COLOR_AFTER:', after);

  await page.goto(`${FRONTEND_URL}/admin/errores`);
  await page.getByRole('button', { name: /editar/i }).first().click();
  console.log('ERROR_DIALOG_COUNT:', await page.getByRole('dialog').count());
  console.log('ERROR_BODY:', await page.locator('body').innerText());

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`${FRONTEND_URL}/admin`);
  const menuButton = page.locator('header button').first();
  console.log('MENU_VISIBLE:', await menuButton.isVisible());
  await menuButton.click();
  console.log('MOBILE_BODY:', await page.locator('body').innerText());
  await expect(menuButton).toBeVisible();
});
