import { test } from '@playwright/test';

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

test('debug settings body', async ({ page }) => {
  const session = await getAdminSession();
  await setSession(page, session);
  await page.goto(`${FRONTEND_URL}/admin/configuracion`);
  await page.waitForTimeout(3000);
  console.log('URL:', page.url());
  console.log('BODY:', await page.locator('body').innerText());
});
