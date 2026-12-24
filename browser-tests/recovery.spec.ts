import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 360, height: 680 }, isMobile: true, hasTouch: true });

test('a paired phone disputes a declined parcel in informal Hinglish and gets a booking', async ({ page, browser }) => {
  test.setTimeout(60000);
  await page.setViewportSize({ width: 1366, height: 820 });
  const context = await browser.newContext({ viewport: { width: 360, height: 665 }, isMobile: true, hasTouch: true });
  try {
    await page.goto('/demo?scenario=refused&language=hinglish');
    await page.getByRole('button', { name: 'Pair a phone' }).click();
    const dialog = page.getByRole('dialog');
    const link = await dialog.getByRole('link', { name: 'Open pairing link' }).getAttribute('href');
    const phone = await context.newPage();
    await phone.goto(link!);
    await phone.getByRole('button', { name: 'Request pairing' }).tap();
    await dialog.getByRole('button', { name: 'Approve phone' }).click();
    await expect(dialog.getByRole('heading')).toHaveText('Phone connected');
    await expect(dialog).toBeHidden({ timeout: 2500 });
    await expect(dialog).toBeHidden();
    const input = phone.locator('form input');
    const turn = async (text: string, match: RegExp) => {
      await input.fill(text);
      await input.press('Enter');
      await expect(phone.locator('.message.agent').last()).toContainText(match);
      await expect(phone.locator('.message.agent').last()).toBeInViewport();
      await expect(input).toHaveValue('');
    };
    await turn('Maine nhi kiya decline, kisne bola', /kisne mana/);
    await turn('Chahiye bro mujhe', /aapko parcel chahiye/i);
    await turn('To Kab bhej rhe h Mera order', /Abhi nayi delivery book nahi/);
    await expect(page.locator('.message.agent').last()).toContainText('Abhi nayi delivery book nahi', { timeout: 10000 });
    await expect(phone.locator('.quick-replies')).not.toContainText('Wapas bhejein');
    const firstFutureDay = phone.locator('.quick-replies button').filter({ hasText: /^(Kal|Parso) \(.+\)$/ }).first();
    await firstFutureDay.tap();
    await phone.getByRole('button', { name: 'subah', exact: true }).tap();
    await expect(phone.locator('.message.agent').last()).toContainText(/Please confirm karein.*subah/);
    await turn('subah nhi shaam', /Please confirm karein.*shaam/);
    await phone.getByRole('button', { name: 'Haan, sahi hai' }).tap();
    await expect(phone.locator('.message.agent').last()).toContainText(/Delivery system ne confirm kiya.*shaam/);
    await turn('kab milega mera order', /confirm kiya.*shaam/);
    await expect(page.getByText('Simulated transport update', { exact: false })).toHaveCount(1, { timeout: 10000 });
    await expect(page.locator('.demo-timeline')).not.toContainText('Needs an operator');
    expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  } finally {
    await context.close();
  }
});

test('phone retries the same message ID when a confirmed write response disappears', async ({ page }) => {
  await page.goto('/demo');
  await page.locator('.quick-replies button').first().tap();
  await expect(page.locator('.message.agent').last()).toContainText('Please confirm');
  const ids: string[] = [];
  await page.route('**/api/customer/conversation', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    ids.push(route.request().postDataJSON().message_id);
    if (ids.length === 1) {
      const res = await route.fetch();
      expect(res.status()).toBe(200);
      return route.abort('connectionreset');
    }
    return route.continue();
  });
  await page.getByRole('button', { name: 'Yes, correct' }).tap();
  await expect(page.locator('.message.agent').last()).toContainText('transport system confirmed');
  expect(ids).toHaveLength(2);
  expect(ids[0]).toBe(ids[1]);
  await expect(page.locator('.message.customer')).toHaveCount(2);
  await expect(page.locator('.demo-timeline li').filter({ hasText: 'Simulated transport update' })).toHaveCount(1);
  await expect(page.locator('.error')).toHaveCount(0);
});

test('a failed send keeps the draft, allows manual retry, then follows Hindi and Tamil in one chat', async ({ page }) => {
  await page.goto('/demo?scenario=refused');
  const input = page.locator('form input');
  let lost = 0;
  await page.route('**/api/customer/conversation', route => {
    if (route.request().method() === 'POST' && ++lost <= 2) return route.abort('internetdisconnected');
    return route.continue();
  });
  await input.fill('मैंने मना नहीं किया, किसने कहा?');
  await input.press('Enter');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(input).toHaveValue('मैंने मना नहीं किया, किसने कहा?');
  await page.getByRole('button', { name: 'Retry' }).tap();
  await expect(page.locator('.message.agent').last()).toContainText('किसने मना');
  await expect(page.locator('.message.customer')).toHaveCount(1);
  await input.fill('எனக்கு பார்சல் வேணும்');
  await input.press('Enter');
  await expect(page.locator('.message.agent').last()).toContainText('எந்த நாள்');
  await expect(input).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.message.customer')).toHaveCount(2);
});

test('return from automatic or requested queue until a person takes over', async ({ page }) => {
  await page.goto('/demo?language=hinglish&scenario=refused');
  const input = page.locator('form input');
  for (const text of ['xyz000', 'xyz000']) {
    await input.fill(text);
    await input.press('Enter');
    await expect(input).toHaveValue('');
  }
  await expect(page.getByRole('button', { name: 'Assistant par wapas' })).toBeVisible();
  await input.fill('Chahiye bro mujhe');
  await input.press('Enter');
  await expect(page.locator('.message.agent').last()).toContainText('Kaunsa din');
  await page.getByRole('button', { name: 'Kisi insaan se baat karein' }).tap();
  await expect(page.getByRole('button', { name: 'Assistant par wapas' })).toBeInViewport();
  await page.reload();
  await page.getByRole('button', { name: 'Assistant par wapas' }).tap();
  await expect(page.locator('.message.agent').last()).toContainText('Main wapas aa gaya');
  await expect(page.locator('.chat-identity')).toContainText('Active');
});
