// Genera og-preview.jpg a partir de tools/og-image.html.
// La plantilla mide 1200×630 y se exporta al doble (2400×1260) para que el texto y los logos sigan nítidos
// cuando WhatsApp la reduce. Calidad JPEG alta: con poca calidad los bordes de las letras y los colores de
// los logos se emborronan.
// Uso: node tools/build-og.js
const { chromium } = require('@playwright/test');
const path = require('path');
const fs = require('fs');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 });
  await page.goto('file://' + path.resolve(__dirname, 'og-image.html'), { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  const out = path.resolve(__dirname, '..', 'og-preview.jpg');
  await page.screenshot({ path: out, type: 'jpeg', quality: 92 });
  await browser.close();
  const kb = (fs.statSync(out).size / 1024).toFixed(0);
  console.log(`og-preview.jpg generado: 2400×1260, ${kb} KB`);
  if (kb > 300) console.warn('Aviso: WhatsApp recomienda imágenes de menos de 300 KB.');
})();
