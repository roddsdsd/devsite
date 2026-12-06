// @ts-check
const { test, expect } = require('@playwright/test');

// Carpetas de recursos que viven en el servidor de despliegue (no en este repo).
const DEPLOY_ASSETS = /\/(imgs|pdfss|invernadero|nx|libros)\//;

/** Recorre la página para disparar las animaciones de aparición. */
async function scrollThrough(page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 400) {
      window.scrollTo({ top: y, behavior: 'instant' });
      await new Promise(r => setTimeout(r, 80));
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  await page.waitForTimeout(2600); // las transiciones duran ~1.4–2.4 s
}

test.describe('Portafolio', () => {
  /** @type {string[]} */ let jsErrors;
  /** @type {string[]} */ let brokenExternal;
  /** @type {string[]} */ let missingLocal;

  test.beforeEach(async ({ page }) => {
    jsErrors = []; brokenExternal = []; missingLocal = [];
    page.on('pageerror', e => jsErrors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) jsErrors.push(m.text()); });
    page.on('response', r => {
      if (r.status() < 400) return;
      const u = r.url();
      if (u.startsWith('http://localhost')) {
        if (DEPLOY_ASSETS.test(u)) missingLocal.push(decodeURIComponent(new URL(u).pathname));
        else brokenExternal.push(`${r.status()} ${u}`);
      } else if (!/google\.com\/maps|gstatic|googleapis\.com\/maps/.test(u)) {
        brokenExternal.push(`${r.status()} ${u}`);
      }
    });
    page.on('requestfailed', r => {
      const u = r.url();
      if (!u.startsWith('http://localhost') && !/google\.com\/maps|gstatic|doubleclick|googleapis\.com\/maps/.test(u)) brokenExternal.push(`FAILED ${u}`);
    });
    await page.goto('/', { waitUntil: 'networkidle' });
  });

  test('carga sin errores de JS y con todos los recursos externos', async ({ page }, info) => {
    await scrollThrough(page);
    expect(jsErrors, 'errores de JavaScript').toEqual([]);
    expect(brokenExternal, 'CDN / fuentes / íconos rotos').toEqual([]);
    expect([...new Set(missingLocal)], 'imágenes o PDFs locales que no cargan').toEqual([]);
  });

  test('contenido solicitado', async ({ page }) => {
    const body = page.locator('body');
    await expect(page.locator('h1')).toHaveText(/Rodolfo\s+Martínez/);
    await expect(page.locator('img[src*="imgg4"]')).toHaveCount(0); // sin foto de perfil
    const gone = ['bcrypt', 'Flutter', 'Android Studio', 'Bluetooth', 'MongoDB', 'Firebase',
      // habilidades blandas retiradas
      'Liderazgo', 'Trabajo en equipo', 'Comunicación efectiva', 'Gestión del tiempo', 'Habilidades blandas'];
    for (const g of gone) await expect(body, `no debe aparecer "${g}"`).not.toContainText(g);
    for (const present of ['Argon2id', 'Google Cloud Platform', 'App Store Connect', 'ChromaDB', 'pgvector', 'Alembic', 'GitHub Actions']) {
      await expect(body).toContainText(present);
    }
    const pct = async name => page.locator('.skill-top', { hasText: name }).locator('.pct').first().textContent();
    expect(await pct('PostgreSQL')).toBe('40%');
    expect(await pct('MySQL')).toBe('30%');
  });

  test('no se mencionan proyectos privados', async ({ page }) => {
    const html = (await page.content()).toLowerCase();
    for (const secret of ['clipbot', 'sgg', 'valzem', 'sport club', 'sportsworld', 'gimnasio', 'getsomeflowbro', 'shorts', 'dgf']) {
      expect(html, `no debe contener "${secret}"`).not.toContain(secret);
    }
    // la DGF aparece solo como empleador en Experiencia, nunca junto a los proyectos
    for (const sel of ['#destacados', '#habilidades', '#metodo', 'head']) {
      expect((await page.locator(sel).innerHTML()).toLowerCase(), sel).not.toContain('fiscaliz');
    }
  });

  test('tipografía única Roboto y sin rótulos en mayúsculas', async ({ page }) => {
    const report = await page.evaluate(() => {
      const fonts = new Set(), upper = [];
      for (const el of document.querySelectorAll('body *')) {
        if (!el.childNodes.length || !el.textContent.trim()) continue;
        const cs = getComputedStyle(el);
        if (el.closest('code,.steps,.trigger,.info,.fa,.fas,.fab,iframe')) continue;
        fonts.add(cs.fontFamily.split(',')[0].replace(/["']/g, '').trim());
        if (cs.textTransform === 'uppercase') upper.push(el.className || el.tagName);
      }
      return { fonts: [...fonts], upper };
    });
    expect(report.fonts).toEqual(['Roboto']);
    expect(report.upper).toEqual([]);
    expect(await page.evaluate(() => document.fonts.check('16px Roboto'))).toBe(true);
  });

  test('oficios: el botón "i" muestra los detalles (incluye manejo de vehículos)', async ({ page }) => {
    const trades = page.locator('#trades .trade');
    await expect(trades).toHaveCount(5);
    await expect(trades.filter({ hasText: 'Manejo de vehículos' })).toHaveCount(1);
    const herrero = trades.filter({ hasText: 'Herrero' });
    const body = herrero.locator('.trade-body');
    const h = () => body.evaluate(e => e.getBoundingClientRect().height);
    await herrero.locator('.info').scrollIntoViewIfNeeded();
    // el hover NO debe desplegar los detalles
    await herrero.hover();
    await page.waitForTimeout(1200);
    expect(await h()).toBeLessThan(2);
    await herrero.locator('.info').click();
    await expect(herrero).toHaveClass(/open/);
    await expect.poll(() => body.evaluate(e => e.getBoundingClientRect().height), { timeout: 3000 }).toBeGreaterThan(30);
    await expect(herrero.locator('.trade-body')).toContainText('Soldadura');
    // un segundo clic lo cierra
    await herrero.locator('.trade-top').click();
    await expect(herrero).not.toHaveClass(/open/);
  });

  test('el texto no repite lo que ya dicen las etiquetas', async ({ page }) => {
    // Para cada bloque con párrafo + etiquetas, ninguna etiqueta debe aparecer dentro del texto.
    const dupes = await page.evaluate(() => {
      const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
      const out = [];
      document.querySelectorAll('.trade, #proyectos .card').forEach(block => {
        const text = norm([...block.querySelectorAll('p, .t, li')].map(e => e.textContent).join(' '));
        block.querySelectorAll('.chip').forEach(c => {
          const stem = norm(c.textContent).split(' ')[0].slice(0, 6);
          if (stem.length >= 4 && text.includes(stem)) out.push(c.textContent);
        });
      });
      return out;
    });
    expect(dupes).toEqual([]);
    // modal de experiencia: la descripción no repite las etiquetas
    await page.locator('.row', { hasText: 'Modelador 3D' }).locator('.view-btn').click();
    const desc = (await page.locator('#doc-desc').textContent()).toLowerCase();
    for (const chip of await page.locator('#doc-chips .chip').allTextContents()) expect(desc).not.toContain(chip.toLowerCase());
  });

  test('sin nada relacionado a Mercado Pago ni pagos', async ({ page }) => {
    const text = (await page.locator('body').innerText()).toLowerCase();
    for (const w of ['mercado pago', 'mercadopago', 'pagos', 'cobro', 'checkout']) expect(text).not.toContain(w);
  });

  test('las tarjetas de tecnologías muestran logos', async ({ page }) => {
    const cards = page.locator('.stack-grid .card');
    await expect(cards).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      const tiles = cards.nth(i).locator('.lt');
      expect(await tiles.count()).toBeGreaterThanOrEqual(6);
      expect(await tiles.locator('img, i').count()).toBe(await tiles.count());
    }
  });

  test('parallax responde al scroll hacia abajo y hacia arriba', async ({ page }, info) => {
    const target = page.locator('#destacados .sec-head');
    const ty = () => target.evaluate(e => parseFloat((getComputedStyle(e).translate.split(' ')[1]) || '0'));
    const scrollTo = async y => { await page.evaluate(v => window.scrollTo({ top: v, behavior: 'instant' }), y); await page.waitForTimeout(3500); }; // el suavizado es lento a propósito
    const top = await target.evaluate(e => e.getBoundingClientRect().top + scrollY);
    const vh = info.project.use.viewport?.height || 900;
    await scrollTo(top - vh * 0.85);           // la tarjeta queda abajo del centro
    const below = await ty();
    await scrollTo(top - vh * 0.05);           // bajando: la tarjeta pasa arriba del centro
    const above = await ty();
    await scrollTo(top - vh * 0.85);           // subiendo de regreso
    const back = await ty();
    expect(below).toBeGreaterThan(2);
    if (info.project.name === 'mobile') {
      // en teléfono la sección se mueve en bloque: el encabezado sube al bajar, sin separarse de su tarjeta
      expect(above).toBeLessThan(below - 2);
      const card = page.locator('#destacados .feat').first();
      const cy = await card.evaluate(e => parseFloat((getComputedStyle(e).translate.split(' ')[1]) || '0'));
      expect(Math.abs(cy - (await ty()))).toBeLessThan(10);
    } else {
      expect(above).toBeLessThan(-2);
    }
    expect(Math.abs(back - below)).toBeLessThan(1.5);
    // las auras del fondo también se desplazan
    const aura = await page.locator('.bg .a1').evaluate(e => getComputedStyle(e).translate);
    expect(aura).not.toBe('none');
  });

  test('sin software especializado ni nota de posiciones en contacto', async ({ page }) => {
    await expect(page.locator('body')).not.toContainText('Software especializado');
    await expect(page.locator('body')).not.toContainText('posiciones profesionales');
  });

  test('"Ver" abre el modal con el PDF y solo descargar/cerrar', async ({ page }) => {
    await page.locator('.row', { hasText: 'CCNAv7' }).locator('.view-btn').click();
    const modal = page.locator('#docModal');
    await expect(modal).toHaveClass(/show/);
    await expect(page.locator('#doc-frame')).toHaveAttribute('src', /CCNAcertificate\.pdf/);
    await expect(page.locator('#doc-desc')).toContainText('redes');
    const actions = modal.locator('.doc-head .actions > *');
    await expect(actions).toHaveCount(2);
    await expect(modal.locator('#doc-download')).toHaveAttribute('href', /CCNAcertificate\.pdf/);
    await modal.locator('[aria-label="Cerrar"]').click();
    await expect(modal).not.toHaveClass(/show/);

    // Experiencia: descripción sin PDF, sin botón de descarga
    await page.locator('.row', { hasText: 'Modelador 3D' }).locator('.view-btn').click();
    await expect(modal).toHaveClass(/show/);
    await expect(page.locator('#doc-download')).toBeHidden();
    await expect(page.locator('#doc-chips')).toContainText('Blender');
    await page.keyboard.press('Escape');
  });

  test('contacto y perfiles en una sola tarjeta', async ({ page }) => {
    const card = page.locator('#contacto .card').filter({ hasText: 'Perfiles' });
    await expect(card).toHaveCount(1);
    await expect(card).toContainText('dsmcf24.s@gmail.com');
    await expect(card).toContainText('LinkedIn');
  });

  test('el título rotativo cambia de palabra sin oficios', async ({ page }) => {
    const words = await page.locator('#rotator > span').allTextContents();
    expect(words.length).toBeGreaterThanOrEqual(5);
    for (const w of words) expect(w).not.toMatch(/herrer|albañil|campesin|jardiner|operador/i);
    const active = () => page.locator('#rotator > span.is-active').textContent();
    const first = await active();
    await page.waitForTimeout(3800);
    expect(await active()).not.toBe(first);
  });

  test('sin desbordamiento horizontal', async ({ page }) => {
    await scrollThrough(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test('interacciones: pasatiempos, CV y galería', async ({ page }) => {
    await page.locator('.hobby[data-tab="music"]').click();
    await expect(page.locator('#about-title')).toHaveText(/musical/i);

    await page.locator('#contacto button', { hasText: 'Ver CV' }).click();
    await expect(page.locator('#docModal')).toHaveClass(/show/);
    await expect(page.locator('#doc-frame')).toHaveAttribute('src', /CURRICULUM/);
    await page.keyboard.press('Escape');
    await expect(page.locator('#docModal')).not.toHaveClass(/show/);

    await page.locator('.gallery-main .next').click();
    await expect(page.locator('#greenhouse-counter')).toHaveText('2 / 5');
  });

  test('menú móvil', async ({ page }, info) => {
    test.skip(info.project.name !== 'mobile', 'solo en móvil');
    await page.locator('#menu-btn').click();
    await expect(page.locator('#mobile-panel')).toHaveClass(/open/);
    await page.locator('#mobile-panel a', { hasText: 'Contacto' }).click();
    await expect(page.locator('#mobile-panel')).not.toHaveClass(/open/);
  });

  test('captura de página completa', async ({ page }, info) => {
    await scrollThrough(page);
    // la aparición es bidireccional: para la captura completa se muestran todas las secciones
    await page.evaluate(() => document.querySelectorAll('[data-reveal]').forEach(e => e.classList.add('is-visible')));
    await page.waitForTimeout(2600);
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    info.annotations.push({ type: 'altura de página', description: `${h}px` });
    await page.screenshot({ path: `screenshots/${info.project.name}-full.png`, fullPage: true });
    await page.screenshot({ path: `screenshots/${info.project.name}-hero.png` });
  });
  test("vista previa al compartir: etiquetas Open Graph e imagen", async ({ page, request }) => {
    const og = async (p) => page.locator(`meta[property="${p}"]`).getAttribute("content");
    for (const p of ["og:title", "og:url", "og:image", "og:type"]) {
      expect(await og(p), p).toBeTruthy();
    }
    // sin descripción: la tarjeta muestra solo imagen, título y enlace
    expect(await page.locator('meta[property="og:description"], meta[name="twitter:description"], meta[name="description"]').count()).toBe(0);
    const img = await og("og:image");
    expect(img).toMatch(/^https:\/\/.+\.jpg$/); // WhatsApp exige URL absoluta
    expect(await page.locator("meta[name=\"twitter:card\"]").getAttribute("content")).toBe("summary_large_image");
    const res = await request.get("/og-preview.jpg");
    expect(res.ok()).toBeTruthy();
    expect((await res.body()).length).toBeLessThan(300 * 1024);
    const dims = await page.evaluate(() => new Promise(r => {
      const i = new Image(); i.onload = () => r([i.naturalWidth, i.naturalHeight]); i.src = "/og-preview.jpg";
    }));
    expect(dims).toEqual([2400, 1260]);   // al doble para que se vea nítida
    expect(await og("og:image:width")).toBe("2400");
    expect(await og("og:image:height")).toBe("1260");
  });

  test("sin palabras en dos colores en títulos y marca", async ({ page }) => {
    const mixed = await page.evaluate(() => [...document.querySelectorAll("h1, h2, .brand")].filter(el => {
      const base = getComputedStyle(el).color;
      return [...el.querySelectorAll("*")].some(c => c.textContent.trim() && getComputedStyle(c).color !== base);
    }).map(el => el.textContent.trim()));
    expect(mixed).toEqual([]);
  });

  test('orden de secciones: trayectoria, tecnologías, destacados, hardware y flujo de trabajo', async ({ page }) => {
    const ids = await page.locator('main > section').evaluateAll(els => els.map(e => e.id));
    expect(ids).toEqual(['inicio', 'trayectoria', 'habilidades', 'destacados', 'proyectos', 'metodo', 'sobre-mi', 'contacto']);
    await expect(page.locator('#habilidades h2')).toHaveText('Tecnologías y dominio');
    await expect(page.locator('#destacados h2')).toHaveText('Proyectos destacados');
    await expect(page.locator('#proyectos h2')).toHaveText('Proyectos de hardware');
  });

  test('proyectos destacados: Inventario Predictivo y Agente Legal RAG, misma altura y con su arquitectura', async ({ page }) => {
    const feats = page.locator('#destacados .feat');
    await expect(feats).toHaveCount(2);
    await expect(feats.nth(0)).toContainText('Inventario Predictivo');
    await expect(feats.nth(0)).toContainText('Sistema de Soporte de Decisiones (DSS) para gestión de inventario');
    await expect(feats.nth(1)).toContainText('sistema experto RAG');
    await expect(feats.nth(0)).toContainText('LSTM');
    await expect(feats.nth(1)).toContainText('Agente Legal RAG');
    await expect(feats.nth(1)).toContainText('Embeddings');
    // las dos tarjetas miden lo mismo y ambas describen tres bloques de arquitectura
    const hs = await feats.evaluateAll(els => els.map(e => e.offsetHeight));
    if ((await page.viewportSize()).width > 1080) expect(Math.abs(hs[0] - hs[1])).toBeLessThanOrEqual(1);
    for (let i = 0; i < 2; i++) await expect(feats.nth(i).locator('.arch')).toHaveCount(3);
    expect(await feats.nth(0).locator('.net span').count()).toBe(9);   // capas de las dos redes
    for (let i = 0; i < 2; i++) {
      const tiles = feats.nth(i).locator('.tech .lt');
      expect(await tiles.count()).toBeGreaterThanOrEqual(8);
      expect(await tiles.locator('img, i').count()).toBe(await tiles.count());
    }
  });

  test('método RUP con fases, disciplinas y flujos con logos', async ({ page }) => {
    await expect(page.locator('.rup-phases-bar span')).toHaveText(['Inicio', 'Elaboración', 'Construcción', 'Transición']);
    expect(await page.locator('.rup-row svg path').count()).toBeGreaterThanOrEqual(6);
    const steps = page.locator('#metodo .steps span');
    expect(await steps.locator('img, i').count()).toBe(await steps.count());
  });

  test('estándares y respaldos: pila de 9 en ciclo; → manda la actual al fondo y ← trae la del fondo', async ({ page }) => {
    const deck = page.locator('#deck');
    const cards = deck.locator('.deck-card');
    await expect(cards).toHaveCount(9);
    const depth = i => cards.nth(i).evaluate(e => +getComputedStyle(e).getPropertyValue('--d'));
    await deck.scrollIntoViewIfNeeded();
    await expect(cards.nth(0)).toHaveClass(/front/);
    expect(await depth(1)).toBe(1);                       // detrás de la primera asoma la segunda
    expect(await depth(8)).toBe(8);                       // la última queda al fondo
    const visibleBehind = await cards.evaluateAll(cs => cs.filter(c => !c.classList.contains('front') && +getComputedStyle(c).opacity > 0.1).length);
    expect(visibleBehind).toBe(8);
    await page.locator('#deck-next').click();             // → la primera se va al fondo
    await expect(cards.nth(1)).toHaveClass(/front/);
    expect(await depth(0)).toBe(8);
    await expect(page.locator('#deck-count')).toHaveText('2 / 9');
    const heights = await cards.evaluateAll(cs => [...new Set(cs.map(c => c.offsetHeight))]);
    expect(heights.length, 'todas las tarjetas miden lo mismo').toBe(1);
    const h0 = await deck.evaluate(d => d.offsetHeight);
    for (let k = 0; k < 4; k++) await page.locator('#deck-next').click();
    expect(await deck.evaluate(d => d.offsetHeight), 'la pila no cambia de altura al avanzar').toBe(h0);
    for (let k = 0; k < 4; k++) await page.locator('#deck-prev').click();
    await page.locator('#deck-prev').click();             // ← la del fondo vuelve al frente
    await expect(cards.nth(0)).toHaveClass(/front/);
    await page.locator('#deck-prev').click();             // el ciclo continúa: la última
    await expect(cards.nth(8)).toHaveClass(/front/);
    await expect(page.locator('#deck-count')).toHaveText('9 / 9');
    await expect(cards.nth(0)).toHaveAttribute('aria-hidden', 'true');
    const fits = await deck.evaluate(d => [...d.children].every(c => c.offsetTop + c.offsetHeight <= d.offsetHeight + 1));
    expect(fits).toBe(true);
  });

  test('oficios: solo uno abierto a la vez', async ({ page }) => {
    const trades = page.locator('#trades .trade');
    await trades.nth(0).locator('.info').scrollIntoViewIfNeeded();
    await trades.nth(0).locator('.info').click();
    await trades.nth(1).locator('.info').click();
    await trades.nth(2).locator('.info').click();
    await expect(page.locator('#trades .trade.open')).toHaveCount(1);
    await expect(trades.nth(2)).toHaveClass(/open/);
  });

  test('la sección de método se titula Flujo de trabajo', async ({ page }) => {
    await expect(page.locator('#metodo h2')).toHaveText('Flujo de trabajo');
    await expect(page.locator('body')).not.toContainText('Cómo trabajo');
    await expect(page.locator('body')).not.toContainText('Met6');
  });

  test('título devsite, usuario roddsdsd, ingeniería y puesto actual', async ({ page }) => {
    await expect(page).toHaveTitle('Rodolfo Martínez · devsite');
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', 'Rodolfo Martínez · devsite');
    const gh = await page.locator('a[href*="github.com"]').evaluateAll(as => as.map(a => a.href));
    expect(gh.length).toBeGreaterThan(0);
    for (const h of gh) expect(h).toContain('github.com/roddsdsd');
    const rows = page.locator('#trayectoria .card').first().locator('.row h4');
    await expect(rows.nth(0)).toHaveText('Ingeniero en Sistemas Computacionales');
    await expect(rows.nth(1)).toHaveText('Certificación de Inglés C1');
    // orden descendente: lo más reciente primero
    const years = await page.locator('#trayectoria .card').first().locator('.row .yr').allTextContents();
    expect(years.map(Number)).toEqual([...years.map(Number)].sort((x, y) => y - x));
    await expect(page.locator('#trayectoria .card').nth(1).locator('.row h4'))
      .toHaveText(['Software Developer Engineer', 'Modelador 3D', 'Desarrollador Full Stack']);
    const exp = page.locator('#trayectoria .card').nth(1).locator('.row').first();
    await expect(exp).toContainText('Software Developer Engineer');
    await expect(exp).toContainText('Dirección General de Fiscalización del Gobierno del Estado de México');
    await expect(exp).toContainText('Jul 2026 — Presente');
  });

  test('más allá del código: música con FL Studio y mazo vertical de libros', async ({ page }) => {
    await expect(page.locator('#hobbies .hobby')).toHaveText(['Música', 'Boxeo', 'Lectura'].map(s => new RegExp(s)));
    await expect(page.locator('body')).not.toContainText('Psicología');
    await expect(page.locator('#about-title')).toContainText('Producción musical y composición');
    await expect(page.locator('#about-title img')).toHaveAttribute('src', 'imgs/fl-studio.png');
    await expect(page.locator('#about-panel')).toContainText('FL Studio');
    await expect(page.locator('#about-panel')).not.toContainText(/mezcla|masterizaci/i);
    // las tres opciones van en una lista vertical
    const xs = await page.locator('#hobbies .hobby').evaluateAll(bs => bs.map(b => Math.round(b.getBoundingClientRect().left)));
    expect(new Set(xs).size).toBe(1);
    await expect(page.locator('#books')).toBeHidden();

    await page.locator('.hobby[data-tab="reading"]').click();
    await expect(page.locator('#books')).toBeVisible();
    const books = page.locator('#book-deck .book');
    await expect(books).toHaveCount(5);
    const covers = await books.locator('img').evaluateAll(is => is.map(i => i.complete && i.naturalWidth > 0));
    expect(covers).toEqual([true, true, true, true, true]);
    const front = () => page.locator('#book-deck .book.front h4').textContent();
    expect(await front()).toBe('Consciousness Explained');
    await page.locator('#book-next').click();
    expect(await front()).toBe('The Architecture of Matter');
    expect(await books.nth(0).evaluate(e => +e.style.getPropertyValue('--d'))).toBe(4);   // el anterior pasó al fondo
    await page.locator('#book-prev').click();
    await page.locator('#book-prev').click();
    expect(await front()).toBe('Rendezvous with Destiny');
    await expect(page.locator('#book-count')).toHaveText('5 / 5');
    await expect(page.locator('#book-deck .book.front p')).not.toBeEmpty();
    // las tarjetas de atrás se asoman por arriba de la del frente (tras la animación)
    await page.waitForTimeout(1300);
    const tops = await books.evaluateAll(els => els.map(e => ({ d: +e.style.getPropertyValue('--d'), top: e.getBoundingClientRect().top })));
    const byDepth = tops.sort((a, b) => a.d - b.d).map(x => x.top);
    for (let i = 1; i < byDepth.length; i++) expect(byDepth[i]).toBeLessThan(byDepth[i - 1]);
  });

  test('disponibilidad para trabajar en CDMX', async ({ page }) => {
    await expect(page.locator('.hero-meta')).toContainText('CDMX');
    await expect(page.locator('#contacto')).toContainText('Disponible para trabajar en CDMX');
  });

  test('todos los PDFs e imágenes locales existen y las fotos son ligeras', async ({ page, request }) => {
    const html = await page.content();
    const local = [...new Set([...html.matchAll(/["'](imgs|pdfss|invernadero|nx|libros)\/[^"']+["']/g)].map(m => m[0].slice(1, -1)))];
    expect(local.length).toBeGreaterThanOrEqual(15);
    for (const p of local) {
      const r = await request.get('/' + encodeURI(p));
      expect(r.status(), p).toBe(200);
      if (p.startsWith('invernadero/')) expect((await r.body()).length, p).toBeLessThan(700 * 1024);
    }
    // las imágenes visibles se decodifican de verdad (no solo responden 200)
    await page.locator('#trayectoria').scrollIntoViewIfNeeded();
    const broken = await page.evaluate(() => [...document.querySelectorAll('img')]
      .filter(i => /\/(imgs|invernadero)\//.test(i.src) && i.complete && i.naturalWidth === 0).map(i => i.src));
    expect(broken).toEqual([]);
  });

  test('el modal muestra el PDF real del documento', async ({ page, request }) => {
    for (const key of ['ccna', 'tecnico', 'ingles-jul']) {
      await page.evaluate(k => window.openDoc(k), key);
      const src = await page.locator('#doc-frame').getAttribute('src');
      const r = await request.get('/' + src.split('#')[0]);
      expect(r.status(), src).toBe(200);
      expect(r.headers()['content-type'], src).toContain('pdf');
      await page.keyboard.press('Escape');
    }
  });

  test('formación y experiencia: iguales al cargar; abrir un oficio no estira formación', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'en móvil van en una sola columna');
    const cards = page.locator('.path-grid > .card');
    await cards.first().scrollIntoViewIfNeeded();
    const heights = () => cards.evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().height)));
    const [f0, e0] = await heights();
    expect(Math.abs(f0 - e0)).toBeLessThanOrEqual(1);
    await page.locator('#trades .trade').nth(0).locator('.info').click();
    await page.waitForTimeout(1200);
    const [f1, e1] = await heights();
    expect(e1).toBeGreaterThan(e0 + 20);
    expect(Math.abs(f1 - f0)).toBeLessThanOrEqual(1);
  });

  test('RUP se explica como proceso iterativo de mejora continua', async ({ page }) => {
    const rup = page.locator('.rup');
    await expect(rup.locator('.rup-intro')).toContainText('iteraciones');
    await expect(rup.locator('.rup-intro')).toContainText('mejora de forma continua');
    await expect(rup.locator('.rup-loop span')).toHaveText(['Planear', 'Diseñar', 'Implementar', 'Probar', 'Evaluar']);
  });
});
