import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function readSampleLink(page: Page, mobile: boolean) {
  await expect(page.getByRole('heading', { name: 'DLV-24081' })).toBeVisible();
  if (mobile) await page.getByRole('button', { name: 'Timeline', exact: true }).click();
  const link = await page.getByRole('link', { name: /Open sample customer chat/ }).getAttribute('href');
  if (mobile) await page.getByRole('button', { name: 'Conversation', exact: true }).click();
  return link;
}

for (const width of [320, 390, 1280]) {
  test.describe(`${width}px operations`, () => {
    test.use({ viewport: { width, height: width === 1280 ? 900 : 730 }, hasTouch: width < 720 });
    test('filters queue, takes ownership, translates both ways and views full timeline', async ({ page, context }) => {
      await page.goto('/ops');
      await page.getByRole('button', { name: 'Open guest dashboard' }).click();
      await expect(page.getByRole('button', { name: /DLV-24081/ })).toBeVisible();
      await page.getByLabel('Filter by language').selectOption('ta');
      await expect(page.getByRole('button', { name: /DLV-24077/ })).toHaveCount(0);
      await page.getByRole('button', { name: /DLV-24081/ }).click();
      await expect(page.getByRole('heading', { name: 'DLV-24081' })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      const caseUrl = page.url();
      const sample = await readSampleLink(page, width < 740);
      expect(sample).toMatch(/^\/chat#/);
      const customer = await context.newPage();
      await customer.goto(sample!);
      await page.getByRole('button', { name: 'Translate to English' }).click();
      await expect(page.getByText('English translation')).toBeVisible();
      await expect(page.getByRole('log')).toContainText(/talk to a person/i);
      await page.getByRole('button', { name: 'Take over' }).click();
      await expect(page.getByText('Assigned to you')).toBeVisible();
      await customer.locator('form input').fill('நாளை காலை சரியாக இருக்கும்.');
      await customer.locator('form input').press('Enter');
      await expect(page.getByRole('log')).toContainText('நாளை காலை சரியாக இருக்கும்.');
      await expect(customer.getByRole('log')).not.toContainText('உறுதி செய்யுங்கள்');
      await page.getByLabel('Insert a saved reply').selectOption({ label: 'I’m reviewing your delivery request.' });
      await page.getByRole('button', { name: 'Translate to Tamil' }).click();
      await expect(page.getByLabel('Tamil preview')).toHaveValue(/சரிபார்க்கிறேன்/u);
      await expect(customer.getByRole('log')).not.toContainText('உங்கள் டெலிவரி கோரிக்கையைச் சரிபார்க்கிறேன்.');
      await page.getByRole('button', { name: 'Send translation' }).click();
      await expect(page.getByRole('log')).toContainText('உங்கள் டெலிவரி கோரிக்கையைச் சரிபார்க்கிறேன்.');
      await expect(customer.getByRole('log')).toContainText('உங்கள் டெலிவரி கோரிக்கையைச் சரிபார்க்கிறேன்.', { timeout: 12000 });
      await page.getByRole('button', { name: 'Timeline' }).click();
      await expect(page.getByText('Operator took ownership')).toBeVisible();
      await page.getByLabel('Include conversation events').check();
      await expect(page.getByText('Operator reply', { exact: true })).toBeVisible();
      await page.goto(caseUrl);
      await expect(page.getByRole('heading', { name: 'DLV-24081' })).toBeVisible();
      if (width < 720) {
        await page.getByRole('button', { name: 'Shipment queue' }).click();
        await expect(page.getByRole('heading', { name: 'Shipment queue' })).toBeVisible();
      }
    });
  });
}

for (const viewport of [{ width: 1280, height: 640 }, { width: 360, height: 405 }]) {
  test.describe(`pinned composer at ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport, hasTouch: viewport.width < 720 });
    test('keeps both send actions visible while a long thread scrolls', async ({ page, request }) => {
      await page.setViewportSize({ width: viewport.width, height: Math.max(600, viewport.height) });
      await page.goto('/ops');
      await page.getByRole('button', { name: 'Open guest dashboard' }).click();
      await page.getByRole('button', { name: /DLV-24081/ }).click();
      const customerPath = await readSampleLink(page, viewport.width < 740);
      const token = customerPath?.split('#')[1];
      expect(token).toBeTruthy();
      await page.getByRole('button', { name: 'Take over' }).click();
      await expect(page.getByText('Assigned to you')).toBeVisible();
      for (let index = 1; index <= 12; index++) {
        const response = await request.post('/api/customer/conversation', {
          headers: { Authorization: 'Bearer ' + token },
          data: { text: `Customer follow-up ${index}. Could you check whether delivery is scheduled for this afternoon?`, message_id: crypto.randomUUID() }
        });
        expect(response.ok()).toBeTruthy();
      }
      const thread = page.getByRole('log', { name: 'Shipment conversation' });
      await expect(thread).toContainText('Customer follow-up 12.');
      await page.setViewportSize(viewport);
      const scrollable = await thread.evaluate(el => el.clientHeight > 0 && el.scrollHeight > el.clientHeight);
      expect(scrollable).toBe(true);
      await thread.evaluate(el => { el.scrollTop = 0; });
      const sendReply = page.getByRole('button', { name: 'Send reply' });
      await expect(sendReply).toBeInViewport({ ratio: 1 });
      await page.getByLabel('Insert a saved reply').selectOption({ label: 'I’m reviewing your delivery request.' });
      await page.getByRole('button', { name: 'Translate to Tamil' }).click();
      const translation = page.getByLabel('Tamil preview');
      const sendTranslation = page.getByRole('button', { name: 'Send translation' });
      await expect(translation).toBeInViewport({ ratio: 1 });
      await expect(sendTranslation).toBeInViewport({ ratio: 1 });
      await sendTranslation.click();
      await expect(thread).toContainText('உங்கள் டெலிவரி கோரிக்கையைச் சரிபார்க்கிறேன்.');
      await expect(sendReply).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => document.scrollingElement?.scrollTop)).toBe(0);
    });
  });
}

test('mobile case header uses one row for identity and gives the conversation room', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto('/ops');
  await page.getByRole('button', { name: 'Open guest dashboard' }).click();
  await page.getByRole('button', { name: /DLV-24081/ }).click();
  await expect(page.getByRole('heading', { name: 'DLV-24081' })).toBeVisible();
  const header = await page.locator('.ops-detail-header').boundingBox();
  expect(header?.height).toBeLessThan(68);
  const thread = await page.getByRole('log', { name: 'Shipment conversation' }).boundingBox();
  expect(thread && header ? thread.y - header.y : Infinity).toBeLessThan(120);
  await expect(page.getByRole('separator', { name: 'Resize shipment queue' })).toBeHidden();
  await expect(page.getByLabel('Case actions')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Resolve case' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Take over' }).click();
  const resolve = page.getByRole('button', { name: 'Resolve case' });
  await expect(resolve).toBeInViewport({ ratio: 1 });
  const resolveBox = await resolve.boundingBox();
  expect(resolveBox?.width).toBeGreaterThanOrEqual(80);
  expect(resolveBox?.height).toBeGreaterThanOrEqual(48);
  const ownedHeader = await page.locator('.ops-detail-header').boundingBox();
  expect(ownedHeader?.height).toBeLessThan(68);
  await resolve.click();
  await expect(page.getByText('This case is read-only.')).toBeVisible();
});

test('desktop divider resizes both panes and remembers the chosen width', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 760 });
  await page.goto('/ops');
  await page.getByRole('button', { name: 'Open guest dashboard' }).click();
  await page.getByRole('button', { name: /DLV-24081/ }).click();
  await expect(page.getByRole('heading', { name: 'DLV-24081' })).toBeVisible();
  const compactHeader = await page.locator('.ops-detail-header').boundingBox();
  expect(compactHeader?.height).toBeLessThanOrEqual(65);
  const divider = page.getByRole('separator', { name: 'Resize shipment queue' });
  const sidebar = page.locator('#ops-queue-pane');
  const detail = page.getByRole('region', { name: 'Shipment details' });
  const widthOf = async (pane: typeof sidebar) => Math.round((await pane.boundingBox())?.width || 0);
  const originalQueue = await widthOf(sidebar);
  const originalChat = await widthOf(detail);
  const grab = await divider.boundingBox();
  expect(grab).toBeTruthy();
  const x = grab!.x + grab!.width / 2;
  const y = grab!.y + grab!.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 140, y, { steps: 6 });
  await page.mouse.up();
  expect(await widthOf(sidebar)).toBe(originalQueue + 140);
  expect(await widthOf(detail)).toBe(originalChat - 140);
  await divider.focus();
  await page.keyboard.press('ArrowLeft');
  expect(await widthOf(sidebar)).toBe(originalQueue + 124);
  await page.reload();
  await expect(divider).toHaveAttribute('aria-valuenow', String(originalQueue + 124));
  await divider.focus();
  await page.keyboard.press('End');
  expect(await widthOf(detail)).toBeGreaterThanOrEqual(390);
  await page.keyboard.press('Home');
  expect(await widthOf(sidebar)).toBe(268);
  await expect(divider).toHaveAttribute('aria-valuenow', '268');
  await divider.dblclick();
  expect(await widthOf(sidebar)).toBe(originalQueue);
});

test('wide desktop centers the workspace under the top bar and scrolls only shipment rows', async ({ page }) => {
  await page.setViewportSize({ width: 1536, height: 695 });
  await page.route('**/api/ops/queue?*', async route => {
    const response = await route.fetch();
    const queue = await response.json();
    const extra = Array.from({ length: 12 }, (_, i) => ({
      ...queue.cases[0], id: `extra-${i}`, awb: `Extra shipment ${i}`
    }));
    await route.fulfill({ response, json: { ...queue, cases: [...queue.cases, ...extra], count: queue.count + extra.length } });
  });
  await page.goto('/ops');
  await page.getByRole('button', { name: 'Open guest dashboard' }).click();
  await page.getByRole('button', { name: /DLV-24081/ }).click();
  await expect(page.getByRole('heading', { name: 'DLV-24081' })).toBeVisible();
  const workspace = await page.locator('.ops-main').boundingBox();
  const brand = await page.locator('.ops-brand').boundingBox();
  const sidebar = await page.locator('.ops-sidebar').boundingBox();
  const detail = await page.getByRole('region', { name: 'Shipment details' }).boundingBox();
  const session = await page.locator('.ops-session').boundingBox();
  expect(workspace!.x).toBe((1536 - workspace!.width) / 2);
  expect(sidebar!.x).toBe(brand!.x);
  expect(detail!.x + detail!.width).toBe(session!.x + session!.width);
  const search = page.getByRole('searchbox', { name: 'Search shipments' });
  const searchBefore = await search.boundingBox();
  const results = page.getByRole('group', { name: 'Shipment results' });
  expect(await results.evaluate(list => {
    list.scrollTop = list.scrollHeight;
    return list.scrollTop;
  })).toBeGreaterThan(0);
  expect(await search.boundingBox()).toEqual(searchBefore);
  await expect(page.getByRole('button', { name: /Extra shipment 11/ })).toBeInViewport();
});
