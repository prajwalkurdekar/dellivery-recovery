import { expect, test } from '@playwright/test';

const now = new Date();
const isoToday = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
}).format(now);
const date = [1, 2, 3].map(offset => new Date(Date.parse(isoToday) + offset * 86400000))
  .find(day => day.getUTCDay() !== 0)!.toISOString().slice(0, 10);

for (const width of [320, 390, 1280]) {
  test.describe(`${width}px chat`, () => {
    test.use({ viewport: { width, height: width === 1280 ? 800 : 680 }, hasTouch: width < 720 });
    test('schedules through confirmation and honours STOP', async ({ page }) => {
      await page.goto('/demo');
      const message = page.locator('form input');
      await expect(message).toBeEnabled();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await message.fill(`Please deliver ${date} in the morning`);
      await page.getByRole('button', { name: 'Send' }).click();
      await expect(page.getByRole('log')).toContainText('Please confirm');
      await page.getByRole('button', { name: 'Yes, correct' }).click();
      await expect(page.getByRole('log')).toContainText('transport system confirmed');
      await message.fill('STOP');
      await page.getByRole('button', { name: 'Send' }).click();
      await expect(page.getByText('This conversation is read-only.')).toBeVisible();
      await expect(page.locator('form input')).toHaveCount(0);
    });
  });
}

test('responds in Hindi, Hinglish and Tamil, and rejects an unsupported pincode', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 620 });
  await page.goto('/demo');
  const message = page.locator('form input');
  await expect(message).toBeEnabled();
  await message.fill(`${date} को सुबह भेजें`);
  await message.press('Enter');
  await expect(page.getByRole('log')).toContainText('कृपया पुष्टि करें');
  await message.fill(`${date} shaam theek hai`);
  await message.press('Enter');
  await expect(page.getByRole('log')).toContainText('Please confirm karein');
  await message.fill(`${date} காலை டெலிவரி வேண்டும்`);
  await message.press('Enter');
  await expect(page.getByRole('log')).toContainText('உறுதி செய்யுங்கள்');
  await page.getByLabel('Delivery scenario').selectOption('address');
  await expect(page.getByRole('log')).toContainText('சரியான முகவரி');
  await page.getByLabel('Language', { exact: true }).selectOption('ta');
  await expect(message).toBeEnabled();
  await message.fill('முகவரி: Flat 302, Shanti Apartments, SBI ATM அருகில், அஞ்சல் குறியீடு 999999');
  await message.press('Enter');
  await expect(page.getByRole('log')).toContainText('டெலிவரி கிடையாது');
  await message.fill('560038');
  await message.press('Enter');
  await expect(page.getByRole('button', { name: 'ஆம், சரி' })).toBeVisible();
  await page.getByRole('button', { name: 'ஆம், சரி' }).click();
  await expect(page.getByRole('log')).toContainText('டெலிவரி அமைப்பு உறுதி செய்தது');
});

test('keeps the message composer in view with a reduced mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/demo');
  const input = page.locator('form input');
  await expect(input).toBeEnabled();
  await input.fill('Can you help me with my delivery?');
  await page.setViewportSize({ width: 360, height: 390 });
  await expect(input).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Send' })).toBeInViewport({ ratio: 1 });
  await expect(input).toHaveValue('Can you help me with my delivery?');
});
