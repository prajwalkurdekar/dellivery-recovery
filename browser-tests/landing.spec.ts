import { expect, test } from '@playwright/test';

test('all five scenarios carry the selected language into the demo', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  const hero = page.getByRole('region', { name: /Fewer returns/i });
  const examples = page.getByRole('region', { name: 'Try a delivery scenario' });
  await expect(examples.getByRole('link')).toHaveCount(5);
  for (const [code, name, message] of [
    ['hi', 'Hindi', 'कल शाम'],
    ['ta', 'Tamil', 'நாளை மாலை'],
    ['en', 'English', 'Tomorrow evening'],
    ['hinglish', 'Hinglish', 'Kal shaam']
  ]) {
    const button = hero.getByRole('button', { name: new RegExp(name) });
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(hero.getByRole('group', { name: 'Sample rescheduling conversation' })).toContainText(message);
    for (const [title, scenario] of [
      ['Missed call', 'reschedule'], ['Wrong address', 'address'], ['No cash', 'cash'],
      ['Parcel declined', 'refused'], ['Deliver later', 'future']
    ]) {
      await expect(examples.getByRole('link', { name: title })).toHaveAttribute('href', '/demo?scenario=' + scenario + '&language=' + code);
    }
    for (const link of await page.locator('a[href^="/demo"]').all()) {
      expect(await link.getAttribute('href')).toContain('language=' + code);
    }
  }
  await examples.getByRole('link', { name: 'Parcel declined' }).click();
  await expect(page.getByLabel('Delivery scenario')).toHaveValue('refused');
  await expect(page.getByRole('log')).toContainText(/Aapko parcel/i);
});

test('the example chat updates its sample timeline without any API calls', async ({ page }) => {
  const apiRequests: string[] = [];
  page.on('request', request => {
    const pathname = new URL(request.url()).pathname;
    if (pathname.startsWith('/api/')) apiRequests.push(pathname);
  });
  await page.setViewportSize({ width: 320, height: 660 });
  await page.goto('/');
  const workflow = page.getByRole('region', { name: /One chat can save/ });
  const timeline = page.getByRole('region', { name: /Step in when/ });
  await expect(timeline).toContainText('Awaiting reply');
  await workflow.getByRole('button', { name: /Tamil/ }).click();
  await expect(timeline).toContainText('Customer replied in Tamil');
  await workflow.getByRole('button', { name: 'ஆம், செய்யுங்கள்' }).click();
  await expect(workflow.getByText('ஆம், செய்யுங்கள்', { exact: true })).toBeVisible();
  await expect(workflow).toContainText('நேரம் ஒதுக்கியுள்ளோம்');
  await expect(timeline).toContainText('Tomorrow evening booked');
  await expect(page.getByRole('link', { name: 'Try the live demo' })).toHaveAttribute('href', '/demo?scenario=reschedule&language=ta');
  await page.getByText('Evaluation and verification', { exact: true }).click();
  await expect(page.getByRole('table')).toContainText('Hinglish');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await workflow.getByRole('button', { name: 'Replay example' }).click();
  await expect(timeline).toContainText('Awaiting reply');
  expect(apiRequests).toEqual([]);
});

test.describe('landing navigation on a phone', () => {
  test.use({ viewport: { width: 375, height: 750 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });

  test('a shared workflow link opens at the example when the page first loads', async ({ page }) => {
    await page.goto('/#workflow');
    await expect(page.getByRole('heading', { name: /One chat can save/ })).toBeInViewport();
  });

  test('menu closes on escape, outside tap and anchor navigation', async ({ page }) => {
    await page.goto('/');
    const open = page.getByRole('button', { name: 'Open navigation' });
    const nav = page.getByRole('navigation', { name: 'Main navigation' });
    await open.tap();
    await expect(nav).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(nav).toBeHidden();
    await expect(open).toBeFocused();
    await open.tap();
    await page.getByRole('img', { name: /courier riding/ }).tap();
    await expect(nav).toBeHidden();
    await open.tap();
    await nav.getByRole('link', { name: 'Operations' }).tap();
    await expect(nav).toBeHidden();
    await expect(page).toHaveURL(/#operations$/);
    const dashboard = page.getByRole('link', { name: 'Explore the dashboard' });
    await expect(dashboard).toBeInViewport();
    await dashboard.tap();
    await expect(page.getByRole('button', { name: 'Open guest dashboard' })).toBeVisible();
  });

  test('the Tamil address scenario opens a usable chat', async ({ page }) => {
    await page.goto('/');
    const hero = page.getByRole('region', { name: /Fewer returns/i });
    await hero.getByRole('button', { name: /Tamil/ }).tap();
    await page.getByRole('link', { name: 'Wrong address' }).tap();
    await expect(page.getByLabel('Delivery scenario')).toHaveValue('address');
    await expect(page.getByRole('log')).toContainText('சரியான முகவரி');
    await expect(page.getByRole('textbox')).toBeInViewport();
  });
});
