// Reduce las fotos de una carpeta a un ancho máximo y las vuelve a guardar como JPEG para la web.
// Al redibujarlas en un canvas se respeta la orientación y se descartan los metadatos EXIF (incluida la ubicación GPS).
// Uso: node tools/optimize-images.js invernadero [anchoMaximo=1600] [calidad=0.82]
const { chromium } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const dir = path.resolve(process.argv[2] || 'invernadero');
const maxW = +(process.argv[3] || 1600);
const quality = +(process.argv[4] || 0.82);

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const name of fs.readdirSync(dir).filter(f => /\.(jpe?g|png)$/i.test(f))) {
    const file = path.join(dir, name);
    const before = fs.statSync(file).size;
    const b64 = fs.readFileSync(file).toString('base64');
    const mime = /png$/i.test(name) ? 'image/png' : 'image/jpeg';
    const out = await page.evaluate(async ({ b64, mime, maxW, quality }) => {
      const img = new Image();
      img.src = `data:${mime};base64,${b64}`;
      await img.decode();
      const scale = Math.min(1, maxW / img.naturalWidth);
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * scale);
      c.height = Math.round(img.naturalHeight * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return { data: c.toDataURL('image/jpeg', quality).split(',')[1], w: c.width, h: c.height };
    }, { b64, mime, maxW, quality });
    fs.writeFileSync(file, Buffer.from(out.data, 'base64'));
    console.log(`${name}: ${(before / 1048576).toFixed(1)} MB → ${(fs.statSync(file).size / 1024).toFixed(0)} KB (${out.w}×${out.h})`);
  }
  await browser.close();
})();
