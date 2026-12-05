// Genera og-image.jpg (1200×630) a partir de tools/og-image.html.
// Uso: node tools/build-og.js
const { chromium } = require('@playwright/test');
const path = require('path');
const fs = require('fs');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.goto('file://' + path.resolve(__dirname, 'og-image.html'), { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  const out = path.resolve(__dirname, '..', 'og-image.jpg');
  await page.screenshot({ path: out, type: 'jpeg', quality: 90 });
  await browser.close();
  const kb = (fs.statSync(out).size / 1024).toFixed(0);
  console.log(`og-image.jpg generado (${kb} KB)`);
  if (kb > 300) console.warn('Aviso: WhatsApp recomienda imágenes de menos de 300 KB.');
})();
