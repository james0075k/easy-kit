import { readFileSync } from 'node:fs';
import { expect, test, type Browser, type Page } from '@playwright/test';
import jsQR from 'jsqr';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
test.beforeEach(async ({ request }) => {
  const up = await request.get(`${api}/health`).then(
    (r) => r.ok(),
    () => false,
  );
  test.skip(!up, 'The backend is not running.');
});
/** Opens Scan to PDF on a "computer" and reads the link out of its QR code, as a phone's camera would. */
async function showCode(page: Page) {
  await page.goto('/tools/scan-to-pdf');
  await page.getByRole('button', { name: 'Use your phone' }).click();
  const { data, width, height } = await page.getByAltText(/^QR code/).evaluate(async (e) => {
    const i = e as HTMLImageElement;
    await i.decode();
    const c = Object.assign(document.createElement('canvas'), {
        width: i.naturalWidth,
        height: i.naturalHeight,
      }),
      g = c.getContext('2d')!;
    g.drawImage(i, 0, 0);
    return { data: [...g.getImageData(0, 0, c.width, c.height).data], width: c.width, height: c.height };
  });
  const link = jsQR(new Uint8ClampedArray(data), width, height)!.data;
  expect(link).toMatch(/^http:\/\/localhost:3000\/phone#[\w-]{22}\.[\w-]{22}$/);
  return link;
}
async function openPhone(browser: Browser, link: string, before?: (p: Page) => Promise<unknown>) {
  const c = await browser.newContext({
    viewport: { width: 375, height: 740 },
    isMobile: true,
    hasTouch: true,
  });
  const p = await c.newPage();
  await before?.(p);
  await p.goto(link);
  // The page takes the key out of the address once it is running.
  await expect(p).toHaveURL(/\/phone$/);
  return p;
}
/** A picture with plenty of detail, so that it takes many pieces to send. */
async function picture(page: Page, name: string) {
  const b64 = await page.evaluate(async () => {
    const c = Object.assign(document.createElement('canvas'), { width: 1200, height: 1600 }),
      g = c.getContext('2d')!,
      d = g.createImageData(c.width, c.height);
    for (let i = 0; i < d.data.length; i += 65536) crypto.getRandomValues(d.data.subarray(i, i + 65536));
    for (let i = 3; i < d.data.length; i += 4) d.data[i] = 255;
    g.putImageData(d, 0, 0);
    return c.toDataURL('image/jpeg', 0.9).split(',')[1];
  });
  return { name, mimeType: 'image/jpeg', buffer: Buffer.from(b64, 'base64') };
}

test('photos go from the phone to the computer, and the server never sees them', async ({
  page,
  browser,
}) => {
  const link = await showCode(page);
  const sentToServer: number[] = [];
  const phone = await openPhone(browser, link, async (p) =>
    p.on('request', (r) => r.method() === 'POST' && sentToServer.push(r.postDataBuffer()?.length ?? 0)),
  );
  await expect(page.getByText(/^Phone connected/)).toBeVisible();
  await expect(phone.getByText(/^Connected to your computer/)).toBeVisible();
  expect(phone.url()).not.toContain('#');
  const files = [await picture(phone, 'a.jpg'), await picture(phone, 'b.jpg')];
  await phone.locator('input[type=file]').setInputFiles(files);
  await expect(phone.getByText('Connected. 2 of 2 on the computer.')).toBeVisible();
  await expect(page.getByAltText('Page 2')).toBeVisible();
  expect(files[0].buffer.length).toBeGreaterThan(500_000);
  expect(Math.max(...sentToServer)).toBeLessThan(10_000);

  const [d] = await Promise.all([
    page.waitForEvent('download'),
    (async () => {
      await page.getByRole('button', { name: 'Save as PDF' }).click();
      await page
        .getByRole('button', { name: /^Download/ })
        .first()
        .click();
    })(),
  ]);
  const { PDFDocument } = await import('@cantoo/pdf-lib');
  expect((await PDFDocument.load(readFileSync(await d.path()))).getPageCount()).toBe(2);
  await expect(phone.getByText('All done. All 2 photos are on the computer.')).toBeVisible();
});

test('a second phone cannot use the same code', async ({ page, browser }) => {
  const link = await showCode(page);
  await openPhone(browser, link);
  await expect(page.getByText(/^Phone connected/)).toBeVisible();
  const second = await openPhone(browser, link);
  await expect(second.getByText(/already been used|has expired/)).toBeVisible();
});

test('when the devices cannot reach each other, both say so and the phone makes the PDF', async ({
  page,
  browser,
}) => {
  const link = await showCode(page);
  const phone = await openPhone(browser, link, (p) =>
    p.addInitScript(() => {
      // Only relay servers allowed, and there are none: the same as a network that blocks devices.
      const Real = window.RTCPeerConnection;
      window.RTCPeerConnection = class extends Real {
        constructor() {
          super({ iceServers: [], iceTransportPolicy: 'relay' });
        }
      };
    }),
  );
  await phone.locator('input[type=file]').setInputFiles(await picture(phone, 'a.jpg'));
  await expect(phone.getByText(/^This phone could not reach the computer/)).toBeVisible({ timeout: 25_000 });
  await expect(page.getByText(/could not reach each other/)).toBeVisible({ timeout: 25_000 });
  await expect(phone.getByAltText('Page 1')).toBeVisible();
  await phone.getByRole('button', { name: 'Save as PDF' }).click();
  await expect(phone.getByText('scan.pdf')).toBeVisible();
  await page.getByRole('button', { name: 'Make a new code' }).click();
  await expect(page.getByAltText(/^QR code/)).toBeVisible();
});

test('the computer notices when the phone leaves, and keeps the pages', async ({ page, browser }) => {
  const link = await showCode(page);
  const phone = await openPhone(browser, link);
  await phone.locator('input[type=file]').setInputFiles(await picture(phone, 'a.jpg'));
  await expect(page.getByAltText('Page 1')).toBeVisible();
  await phone.close();
  await expect(page.getByText(/^The phone is no longer connected/)).toBeVisible();
  await expect(page.getByAltText('Page 1')).toBeVisible();
});

test('the phone page without a code explains itself', async ({ page }) => {
  await page.goto('/phone');
  await expect(page.getByText(/^Open this page by scanning the code/)).toBeVisible();
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/);
});
