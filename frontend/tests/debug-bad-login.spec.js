import { test } from '@playwright/test';

test('debug bad login', async ({ page }) => {
  await page.goto('http://localhost:3000/login');
  await page.getByLabel(/correo electronico/i).fill('admin@tudominio.com');
  await page.getByLabel(/contrasena/i).fill('Incorrecta123');
  await page.getByRole('button', { name: /ingresar/i }).click();
  await page.waitForTimeout(2000);
  console.log('BODY:', await page.locator('body').innerText());
});
