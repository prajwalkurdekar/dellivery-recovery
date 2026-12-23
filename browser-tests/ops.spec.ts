import { expect, test } from '@playwright/test';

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
      const sample = await page.getByRole('link', { name: /Open sample customer chat/ }).getAttribute('href');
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
      const customerPath = await page.getByRole('link', { name: /Open sample customer chat/ }).getAttribute('href');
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
