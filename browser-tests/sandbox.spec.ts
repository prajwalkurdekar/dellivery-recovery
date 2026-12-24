import { expect, test } from '@playwright/test';

test.use({ isMobile: true, hasTouch: true, viewport: { width: 320, height: 640 } });

test('a phone retries an interrupted demo opening with the original ID and restores it on refresh', async ({ page }) => {
  const attempts: string[] = [];
  let firstId = '';
  await page.route('**/api/demo/conversations', async route => {
    attempts.push(route.request().postDataJSON().start_id);
    if (attempts.length === 1) {
      firstId = (await (await route.fetch()).json()).conversation_id;
      return route.abort('connectionreset');
    }
    return route.continue();
  });
  await page.goto('/demo?scenario=address&language=ta');
  await expect(page.getByRole('log')).toContainText('சரியான முகவரி');
  await page.reload();
  await expect(page.getByRole('log')).toContainText('சரியான முகவரி');
  expect(attempts.length).toBe(2);
  expect(attempts[0]).toMatch(/^[a-f0-9-]{36}$/);
  expect(attempts[0]).toBe(attempts[1]);
  expect(await page.evaluate(() => sessionStorage.getItem('dellivery.demo.address.ta'))).toBe(firstId);
});

test('simulation is an explicit choice after a failed start and remains labelled', async ({ page }) => {
  const attempts: { start_id: string; fallback: boolean }[] = [];
  await page.route('**/api/demo/conversations', route => {
    const data = route.request().postDataJSON();
    attempts.push(data);
    if (data.fallback) return route.continue();
    return route.fulfill({ status: 503, json: { error: 'TMS sandbox busy. Retry or use simulation.' } });
  });
  await page.goto('/demo?scenario=address&language=ta');
  const fallback = page.getByRole('button', { name: 'Use simulation' });
  await expect(fallback).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await page.getByRole('button', { name: 'Try again' }).tap();
  await expect(fallback).toBeVisible();
  await fallback.tap();
  await expect(page.locator('.demo-mode')).toContainText('Simulation');
  await expect(page.locator('.demo-mode')).toContainText('No TMS writes');
  expect(attempts.map(a => a.fallback)).toEqual([false, false, true]);
  expect(new Set(attempts.map(a => a.start_id)).size).toBe(1);
  await page.getByRole('button', { name: 'மாதிரி முகவரி' }).tap();
  await page.getByRole('button', { name: 'ஆம், சரி' }).tap();
  await expect(page.locator('.message.agent').last()).toContainText('டெலிவரி அமைப்பு உறுதி செய்தது');
  await page.locator('.demo-timeline summary').tap();
  await expect(page.locator('.demo-history')).toContainText('Simulated transport update');
  await expect(page.locator('.message.agent').last().locator('time')).toBeInViewport();
  await expect(page.getByRole('textbox')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.transport-receipt')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.demo-mode')).toContainText('Simulation');
  expect(attempts).toHaveLength(3);
});

test('returning from simulation requests a new live shipment with a fresh ID', async ({ page }) => {
  const attempts: { start_id: string; fallback: boolean }[] = [];
  await page.route('**/api/demo/conversations', async route => {
    const body = route.request().postDataJSON();
    attempts.push(body);
    if (!body.fallback) return route.fulfill({ status: 503, json: { error: 'TMS sandbox busy.' } });
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...await response.json(), sandbox_available: true } });
  });
  await page.goto('/demo');
  await page.getByRole('button', { name: 'Use simulation' }).tap();
  const retry = page.getByRole('button', { name: 'Start live' });
  await expect(retry).toBeInViewport({ ratio: 1 });
  await expect(retry.locator('span')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await retry.tap();
  await expect(page.getByRole('alert')).toContainText('TMS sandbox busy');
  expect(attempts.map(a => a.fallback)).toEqual([false, true, false]);
  expect(attempts[2].start_id).not.toBe(attempts[0].start_id);
});

test('phone rotation and a keyboard that only shrinks the visual viewport keep the draft accessible', async ({ page }) => {
  await page.goto('/demo?scenario=address&language=ta');
  const input = page.getByRole('textbox');
  const send = page.locator('button.send');
  await input.fill('முகவரி');
  for (const { width, height, keyboard } of [
    { width: 320, height: 640, keyboard: 300 },
    { width: 844, height: 390, keyboard: 205 }
  ]) {
    await page.setViewportSize({ width, height });
    await expect(send).toBeInViewport({ ratio: 1 });
    await page.evaluate(available => {
      Object.defineProperty(window.visualViewport, 'height', { value: available, configurable: true });
      window.visualViewport!.dispatchEvent(new Event('resize'));
    }, height - keyboard);
    await expect(input).toHaveValue('முகவரி');
    for (const control of [input, send, page.getByRole('log')]) {
      const box = await control.boundingBox();
      expect(box!.height).toBeGreaterThan(40);
      expect(box!.y + box!.height).toBeLessThanOrEqual(height - keyboard);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.evaluate(() => {
      Reflect.deleteProperty(window.visualViewport!, 'height');
      window.visualViewport!.dispatchEvent(new Event('resize'));
    });
    await expect(page.getByRole('button', { name: 'Pair a phone' })).toBeVisible();
  }
});
