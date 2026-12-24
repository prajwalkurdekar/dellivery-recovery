import { expect, test } from '@playwright/test';
import { PNG } from 'pngjs';
import jsQR from 'jsqr';

for (const width of [320, 390, 1280]) {
  test(`landing and instant demo at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: /Fewer returns.*More deliveries/i })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Try the live demo' })).toBeInViewport();
    await expect(page.getByRole('link', { name: 'Open dashboard' })).toBeInViewport();
    const courier = page.getByRole('img', { name: /courier riding/ });
    await expect.poll(() => courier.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const asset = await page.request.get('/demo-hero.webp');
    expect(asset.headers()['content-type']).toBe('image/webp');
    await page.getByText('Evaluation and verification', { exact: true }).click();
    await expect(page.getByRole('table', { name: 'Replay results by language' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Read the evaluation report on GitHub' })).toBeVisible();
    await page.getByRole('link', { name: 'Try the live demo' }).click();
    await expect(page.getByRole('log')).toContainText('Your delivery attempt was unsuccessful');
    await page.getByLabel('Delivery scenario').selectOption('cash');
    await expect(page.getByRole('log')).toContainText('Cash was unavailable');
    await expect(page.getByRole('textbox', { name: 'Type a message…' })).toBeInViewport();
  });
}

test('a decoded QR pairs one phone, keeps desktop operations, and revokes phone control on disconnect', async ({ browser, page }) => {
  test.setTimeout(45000);
  await page.setViewportSize({ width: 1280, height: 820 });
  const phoneContext = await browser.newContext({ viewport: { width: 375, height: 680 }, isMobile: true, hasTouch: true });
  try {
    const phone = await phoneContext.newPage();
    await page.goto('/demo?language=ta');
    await expect(page.getByRole('log')).toContainText('உங்கள் டெலிவரி');
    const opsPath = await page.getByRole('link', { name: 'Open in operations' }).getAttribute('href');
    const demoId = new URL(opsPath!, page.url()).searchParams.get('case');
    await page.getByRole('button', { name: 'Pair a phone', exact: true }).click();
    const dialog = page.getByRole('dialog');
    const qrImage = dialog.getByRole('img', { name: 'QR code for this demonstration shipment' });
    await expect(qrImage).toBeVisible();
    const source = await qrImage.getAttribute('src');
    const png = PNG.sync.read(Buffer.from(source!.split(',')[1], 'base64'));
    const scanned = jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data;
    expect(scanned).toBe(await dialog.getByRole('link', { name: 'Open pairing link' }).getAttribute('href'));

    await phone.goto(scanned!);
    const request = phone.waitForResponse(response => response.url().endsWith('/api/pair/request'));
    await phone.getByRole('button', { name: 'Request pairing' }).click();
    const { phone_token: phoneToken, code } = await (await request).json();
    await expect(phone.getByRole('status')).toHaveText(code);
    await expect(dialog.getByText(code, { exact: true })).toBeVisible();
    const check = (token: string) => ({ headers: { Authorization: 'Bearer ' + token } });
    expect((await phone.request.get('/api/customer/conversation', check(phoneToken))).status()).toBe(404);
    const duplicate = await page.request.post('/api/pair/request', {
      data: { invite: new URL(scanned!).hash.slice(1) }
    });
    expect(duplicate.ok()).toBe(false);
    await dialog.getByRole('button', { name: 'Approve phone' }).click();
    await expect(dialog.getByRole('heading')).toHaveText('Phone connected');
    await expect(dialog).toBeHidden({ timeout: 2500 });
    await expect(phone.getByRole('log')).toContainText('உங்கள் டெலிவரி');
    expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    const phoneDetails = await (await phone.request.get('/api/customer/conversation', check(phoneToken))).json();
    expect(phoneDetails.conversation_id).not.toBe(demoId);
    expect(phoneDetails.ops_path).toBeUndefined();
    expect((await phone.request.get('/api/ops/queue', check(phoneToken))).status()).toBe(401);

    await expect(dialog).toBeHidden();
    await expect(page.getByText('The paired phone controls customer replies.')).toBeVisible();
    const blocked = await page.request.post('/api/customer/conversation', {
      ...check(demoId!), data: { text: 'Desktop should be blocked', message_id: crypto.randomUUID() }
    });
    expect(blocked.status()).toBe(409);
    await phone.getByRole('button', { name: 'மனிதரிடம் பேச வேண்டும்' }).click();
    await expect(page.getByRole('log')).toContainText('மனிதரிடம் பேச வேண்டும்');

    const ops = await page.context().newPage();
    await ops.goto(opsPath!);
    await expect(ops.getByRole('button', { name: 'Take over' })).toBeVisible();
    await ops.getByRole('button', { name: 'Take over' }).click();
    await ops.getByLabel('Reply to customer').fill('உங்கள் கோரிக்கையைச் சரிபார்க்கிறேன்.');
    await ops.getByRole('button', { name: 'Send reply' }).click();
    await expect(phone.getByRole('log')).toContainText('உங்கள் கோரிக்கையைச் சரிபார்க்கிறேன்.');
    await ops.close();

    await expect(page.locator('.phone-status')).toHaveText('Phone connected');
    await page.getByRole('button', { name: 'Disconnect' }).click();
    await expect(page.getByRole('button', { name: 'Pair a phone' })).toBeVisible();
    expect((await phone.request.get('/api/customer/conversation', check(phoneToken))).status()).toBe(404);
    await expect(page.locator('form input')).toBeEnabled();
  } finally {
    await phoneContext.close();
  }
});

test('a paired phone switches from English to Tamil automatically and completes a booking', async ({ browser, page }) => {
  const phoneContext = await browser.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true });
  try {
    await page.goto('/demo');
    await expect(page.getByRole('log')).toContainText('Your delivery attempt was unsuccessful.');
    await page.getByRole('button', { name: 'Pair a phone', exact: true }).click();
    const dialog = page.getByRole('dialog');
    const link = await dialog.getByRole('link', { name: 'Open pairing link' }).getAttribute('href');
    const phone = await phoneContext.newPage();
    await phone.goto(link!);
    await phone.getByRole('button', { name: 'Request pairing' }).click();
    await dialog.getByRole('button', { name: 'Approve phone' }).click();
    const field = phone.locator('form input');
    await expect(field).toBeEnabled();
    await expect(phone.getByLabel('Language')).toHaveValue('auto');
    const today = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', weekday: 'short' }).format();
    const dateText = today === 'Sat' ? 'Naalai marunaal' : 'Naalaikku';
    await field.fill(dateText + ' kaalaila parcel anuppunga');
    await field.press('Enter');
    await expect(phone.getByRole('log')).toContainText('உறுதி செய்யுங்கள்');
    await field.fill('Seri anuppunga');
    await field.press('Enter');
    await expect(phone.getByRole('log')).toContainText('டெலிவரி அமைப்பு உறுதி செய்தது');
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('log')).toContainText('டெலிவரி அமைப்பு உறுதி செய்தது');
  } finally {
    await phoneContext.close();
  }
});

test('choosing a language updates the untouched practice opening without posting a duplicate', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/demo');
  await expect(page.getByRole('log')).toContainText('Your delivery attempt was unsuccessful.');
  await page.getByLabel('Language').selectOption('hi');
  await expect(page.getByRole('log')).toContainText('आपकी डिलीवरी पूरी नहीं हो पाई');
  await expect(page.locator('.message.agent')).toHaveCount(1);
  await page.getByLabel('Language').selectOption('ta');
  await expect(page.getByRole('log')).toContainText('உங்கள் டெலிவரி முடியவில்லை');
  await expect(page.locator('.message.agent')).toHaveCount(1);
});
