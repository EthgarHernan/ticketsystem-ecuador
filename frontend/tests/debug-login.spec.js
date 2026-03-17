import { test } from '@playwright/test';

test('debug login', async ({ page }) => {
  page.on('response', async (response) => {
    if (response.status() >= 500) {
      console.log('RESPONSE_ERROR:', response.status(), response.url());
      try {
        console.log('RESPONSE_BODY:', await response.text());
      } catch (error) {
        console.log('RESPONSE_BODY_ERROR:', error.message);
      }
    }
  });
  page.on('pageerror', (err) => console.log('PAGEERROR:', err.message));
  await page.goto('http://localhost:3000/login');
  await page.waitForTimeout(3000);
  console.log('URL:', page.url());
  console.log('BODY_LENGTH:', (await page.locator('body').innerText()).length);
});


