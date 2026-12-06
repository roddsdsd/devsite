# Procedimientos

Comandos para repetir a mano cada acción que hace el agente en este proyecto.
Todos se ejecutan en una terminal (PowerShell o Git Bash) **dentro de la carpeta del proyecto**:

```bash
cd C:\Users\Denso\OneDrive\Desktop\devsite
```

> Convención: lo que va después de `#` es un comentario; no hace falta escribirlo.

---

## 1. Subir el proyecto a GitHub por primera vez

Convierte la carpeta en un repositorio de git y la envía al repositorio vacío de GitHub.

```bash
git init -b main                                   # crea el repositorio local con la rama "main"
git add .                                          # prepara todos los archivos (respeta .gitignore)
git commit -m "Portafolio inicial"                 # guarda una "foto" del proyecto
git remote add origin https://github.com/roddsdsd/devsite.git   # enlaza con GitHub
git push -u origin main                            # sube la rama y la deja enlazada
```

- `.gitignore` evita subir `node_modules/`, `screenshots/`, `test-results/` y `playwright-report/` (se regeneran solos).
- La primera vez, Windows puede abrir el navegador para iniciar sesión en GitHub. Después queda guardado.
- Si `git push` responde *rejected* porque el repositorio remoto ya tiene archivos (por ejemplo, un README), antes de reintentar ejecuta `git pull origin main --allow-unrelated-histories`.

## 2. Subir cambios posteriores

Úsalo después de cada mejora que quieras publicar.

```bash
git status                       # muestra qué archivos cambiaron
git add .                        # prepara todos los cambios
git commit -m "Describe el cambio en una línea"
git push                         # envía a GitHub (ya no hace falta "-u origin main")
```

Para deshacer cambios **no guardados** en un archivo: `git restore index.html`.
Para ver el historial: `git log --oneline`.

## 3. Instalar las herramientas (una vez por computadora)

Instala Playwright, el navegador automatizado que revisa el sitio después de cada iteración.

```bash
npm ci                                   # instala las dependencias exactas de package-lock.json
npx playwright install chromium          # descarga el navegador que usan las pruebas
```

- Requiere Node.js 20 o superior (`node --version`).
- `npm ci` sustituye a lo que el agente hizo originalmente (`npm init -y` + `npm install -D @playwright/test`).

## 4. Ver el sitio en tu navegador

```bash
npm run serve            # levanta un servidor local
```

Abre <http://localhost:4173>. Para detenerlo, presiona `Ctrl + C` en la terminal.

> Abrir `index.html` con doble clic (`file://`) puede impedir que el navegador muestre los PDFs dentro del modal. Usa siempre el servidor local.

### Dónde viven las imágenes y los PDFs

| Carpeta | Contenido | Origen en tu equipo |
|---|---|---|
| `imgs/` | Logos de instituciones | `Documents\PROFESIONAL\PORTAFOLIO\portafolio02\resourcss` |
| `pdfss/` | Certificados, constancias y CV | `...\portafolio02\pdfss` y `Documents\PROFESIONAL\CURRICULUM V2` |
| `nx/` | Certificado EF SET de julio | `Documents\EF SET Certificate.pdf` |
| `invernadero/` | Fotos del invernadero (optimizadas) | `...\portafolio02\*.jpg` |
| `libros/` | Portadas de la sección Lectura (360 px) | *La Divina Comedia*: primera página de `Documents\ARTE\Libros\La_divina_comedia-Dante_Alighieri.pdf`; las demás, de covers.openlibrary.org |
| `imgs/fl-studio.png` | Logo de FL Studio (Música) | Wikipedia (Simple Icons no lo tiene) |

Para actualizar un documento, reemplaza el archivo **con el mismo nombre** y sube el cambio (sección 2). Si cambia el nombre, también hay que cambiar la ruta en `index.html`.

### Agregar o reemplazar fotos

Las fotos de celular pesan 10 MB o más. Antes de subirlas, redúcelas:

```bash
node tools/optimize-images.js invernadero     # ancho máximo 1600 px, JPEG de calidad web
```

Además de bajar el peso (de ~11 MB a ~300 KB), quita los metadatos EXIF, incluida la ubicación GPS de la foto.

Para las portadas de libros se usa el mismo script con un ancho menor:

```bash
node tools/optimize-images.js libros 360 0.85
```

Para agregar un libro: guarda su portada como `libros/<nombre>.jpg`, optimízala y copia un bloque `<article class="book">` dentro de `#book-deck` en `index.html` (portada, título, autor · año y sinopsis).

## 5. Verificar el sitio con Playwright

Es lo que el agente ejecuta después de cada cambio. Levanta el servidor solo y revisa escritorio y móvil.

```bash
npm test                                   # corre todas las pruebas
npx playwright test -g "parallax"          # solo las pruebas cuyo nombre contiene "parallax"
npx playwright test --project=mobile       # solo la vista móvil (o --project=desktop)
npm run report                             # abre el reporte HTML del último intento
```

Qué revisa: errores de JavaScript, recursos de CDN rotos, el contenido solicitado, que no se mencionen los proyectos privados, solo Roboto, oficios con clic, el modal de PDFs, el parallax y el desbordamiento en móvil.
Las capturas quedan en `screenshots/` (`desktop-full.png`, `mobile-full.png`…).

Si una prueba falla, la terminal indica cuál y por qué. El detalle paso a paso se abre con:

```bash
npx playwright show-trace test-results/<carpeta-de-la-prueba>/trace.zip
```

## 6. Verificación automática en GitHub (CI)

No requiere comandos: cada `git push` a `main` ejecuta las mismas pruebas en GitHub
(`.github/workflows/playwright.yml`).

- Resultado: pestaña **Actions** del repositorio (✓ verde = todo pasó).
- Reporte y capturas: dentro de la ejecución, en **Artifacts → reporte-y-capturas**.
- Para lanzarlo a mano: **Actions → Verificación del portafolio → Run workflow**.

## 7. Comprobar que un logo de CDN existe antes de usarlo

El agente verifica cada URL de logo antes de agregarla. A mano:

```bash
curl -I https://cdn.simpleicons.org/docker
```

`HTTP/2 200` significa que existe; `404` significa que no existe y hay que usar otro logo o un ícono de Font Awesome.
Catálogos: [Devicon](https://devicon.dev) · [Simple Icons](https://simpleicons.org).

## 8. Vista previa al compartir el enlace (WhatsApp, LinkedIn, Telegram)

La tarjeta sale de las etiquetas `og:*` del `<head>` de `index.html` y de la imagen `og-preview.jpg` (2400×1260, menos de 300 KB). No lleva descripción a propósito: WhatsApp muestra solo la imagen, el título y el enlace. El título no se puede quitar: si falta `og:title`, WhatsApp usa el `<title>` de la pestaña.

**Por qué no funciona con `joserodolfomartinezcruz.rf.gd`:** InfinityFree muestra primero una verificación en JavaScript (`aes.js`) a todo visitante. WhatsApp no ejecuta JavaScript y solo ve esa página vacía, así que no hay vista previa. El plan gratuito no permite desactivarla. Compruébalo así:

```bash
curl -A "WhatsApp/2.23.20.0 A" https://joserodolfomartinezcruz.rf.gd/   # devuelve el reto aes.js, no tu página
```

**Solución: publicar con GitHub Pages** (gratis, sin reto anti-bots):

1. En GitHub abre el repositorio → **Settings → Pages**.
2. En *Build and deployment* elige **Deploy from a branch**, rama **main**, carpeta **/ (root)** y pulsa **Save**.
3. Unos minutos después el sitio queda en <https://roddsdsd.github.io/devsite/>. Ese es el enlace que se comparte.
4. Las imágenes y los PDFs ya están en el repositorio (sección 4), así que se publican junto con la página.

Si cambias de dominio, sustituye `https://roddsdsd.github.io/devsite/` en las etiquetas `og:url`, `og:image`, `twitter:image` y `canonical` de `index.html`.

**Regenerar la imagen** después de editar `tools/og-image.html`:

```bash
node tools/build-og.js          # crea og-preview.jpg (2400×1260) en la raíz e indica su peso
```

**Comprobar la vista previa:**

- Pega el enlace en <https://developers.facebook.com/tools/debug/> (WhatsApp usa el mismo lector) y pulsa *Scrape Again* para forzar la lectura actual.
- WhatsApp guarda la vista previa en caché. Si cambiaste la imagen, comparte el enlace con un parámetro nuevo, por ejemplo `https://roddsdsd.github.io/devsite/?v=3`. Usa un número distinto cada vez que cambies el título o la imagen: si WhatsApp leyó el enlace cuando el repositorio era privado (404), recuerda ese resultado vacío durante días.

**Tarjeta grande o miniatura cuadrada:** la decide WhatsApp, no las etiquetas. La app del teléfono suele generar la tarjeta horizontal grande; WhatsApp de escritorio o web genera casi siempre una miniatura cuadrada con el centro de la imagen. El diseño está pensado para la tarjeta horizontal: solo nombre, rol y logos grandes, exportado al doble de resolución para que no se pixele al reducirse. Si cambias el diseño, también cambia el nombre del archivo (`og-preview.jpg` → otro) para que WhatsApp no reutilice la imagen anterior.
