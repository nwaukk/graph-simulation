import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { PDFDocument } from 'pdf-lib';

const require = createRequire(import.meta.url);
const DIST_DIR = path.resolve(process.cwd(), 'dist');
const SHOT_DIR = '/tmp/graphbook-qa';
fs.mkdirSync(SHOT_DIR, { recursive: true });

async function loadChromium() {
  try {
    const pw = await import('playwright');
    return pw.chromium;
  } catch {
    const pw = await import('/usr/local/share/bun-global/node_modules/playwright/index.mjs');
    return pw.chromium;
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
};

function startStaticServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const rawUrl = (req.url || '/').split('?')[0];
      let filePath = path.join(rootDir, rawUrl === '/' ? 'index.html' : rawUrl);
      if (!filePath.startsWith(rootDir)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(rootDir, 'index.html');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function assert(cond, msg, results, name) {
  results.push({ name, passed: Boolean(cond), detail: msg });
  const tag = cond ? 'PASS' : 'FAIL';
  console.log(`[${tag}] ${name} — ${msg}`);
}

async function measureReferenceToolbar(page, label) {
  return page.evaluate((lbl) => {
    const panel = document.querySelector('.ref-panel-container');
    if (!panel) return { found: false, lbl };
    const panelRect = panel.getBoundingClientRect();
    const toolbar = panel.querySelector('[data-ref-toolbar="true"]') || panel.querySelector('[role="toolbar"]')?.parentElement;
    const toolbars = Array.from(panel.querySelectorAll('[role="toolbar"]'));
    const strip = panel.querySelector('[aria-label*="Restore Reference"], [data-ref-slim-strip="true"]');
    let containerEl = toolbar;
    if (!containerEl && toolbars.length > 0) {
      containerEl = toolbars[0].parentElement;
    }
    const totalHeight = containerEl
      ? Math.round(containerEl.getBoundingClientRect().height)
      : strip
        ? Math.round(strip.getBoundingClientRect().height)
        : 0;

    const clipped = [];
    const overlaps = [];
    const untitledIcons = [];
    const shortTargets = [];

    for (const tb of toolbars) {
      const tbRect = tb.getBoundingClientRect();
      if (tbRect.width === 0 || tbRect.height === 0) continue;
      if (tb.scrollWidth > tb.clientWidth + 2) {
        clipped.push({
          aria: tb.getAttribute('aria-label') || 'toolbar',
          scrollW: tb.scrollWidth,
          clientW: tb.clientWidth,
        });
      }
      const controls = Array.from(tb.querySelectorAll('button, input, a')).filter((el) => {
        const r = el.getBoundingClientRect();
        const st = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && st.display !== 'none' && st.visibility !== 'hidden';
      });
      for (const el of controls) {
        const r = el.getBoundingClientRect();
        if (r.right > tbRect.right + 2 || r.left < tbRect.left - 2) {
          clipped.push({
            text: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24),
            elRight: Math.round(r.right),
            tbRight: Math.round(tbRect.right),
          });
        }
        if (r.height < 36) {
          // Small chevron inside grouped split button is allowed to share row height; report only standalone buttons
          shortTargets.push({
            text: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24),
            w: Math.round(r.width),
            h: Math.round(r.height),
          });
        }
        const text = (el.textContent || '').trim();
        if (!text && !el.getAttribute('title') && !el.getAttribute('aria-label')) {
          untitledIcons.push(el.tagName);
        }
      }
      for (let i = 0; i < controls.length; i++) {
        const a = controls[i].getBoundingClientRect();
        for (let j = i + 1; j < controls.length; j++) {
          const b = controls[j].getBoundingClientRect();
          const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (ox > 3 && oy > 3 && !controls[i].contains(controls[j]) && !controls[j].contains(controls[i])) {
            overlaps.push({
              a: (controls[i].getAttribute('aria-label') || controls[i].textContent || '').trim().slice(0, 18),
              b: (controls[j].getAttribute('aria-label') || controls[j].textContent || '').trim().slice(0, 18),
              ox: Math.round(ox),
              oy: Math.round(oy),
            });
          }
        }
      }
    }

    // Check bottom-right 64x64 viewport zone has no visible interactive buttons
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const brHits = [];
    for (const el of document.querySelectorAll('button, a, input, select')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const st = getComputedStyle(el);
      if (st.visibility === 'hidden' || st.display === 'none' || Number(st.opacity) === 0) continue;
      // Ignore off-screen items clipped by a scrolling ancestor
      let clipLeft = 0;
      let clipTop = 0;
      let clipRight = vw;
      let clipBottom = vh;
      let p = el.parentElement;
      while (p) {
        const pst = getComputedStyle(p);
        if (pst.overflowX !== 'visible' || pst.overflowY !== 'visible') {
          const pr = p.getBoundingClientRect();
          if (pst.overflowX !== 'visible') {
            clipLeft = Math.max(clipLeft, pr.left);
            clipRight = Math.min(clipRight, pr.right);
          }
          if (pst.overflowY !== 'visible') {
            clipTop = Math.max(clipTop, pr.top);
            clipBottom = Math.min(clipBottom, pr.bottom);
          }
        }
        p = p.parentElement;
      }
      const visLeft = Math.max(r.left, clipLeft);
      const visRight = Math.min(r.right, clipRight);
      const visTop = Math.max(r.top, clipTop);
      const visBottom = Math.min(r.bottom, clipBottom);
      if (visRight <= visLeft || visBottom <= visTop) continue;
      if (visRight > vw - 64 && visBottom > vh - 64) {
        brHits.push({
          label: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 28),
          right: Math.round(visRight),
          bottom: Math.round(visBottom),
        });
      }
    }

    return {
      found: true,
      lbl,
      panelWidth: Math.round(panelRect.width),
      toolbarRows: toolbars.filter((t) => t.getBoundingClientRect().height > 0).length,
      totalHeight,
      clipped,
      overlaps,
      untitledIcons,
      shortTargets,
      brHits,
    };
  }, label);
}

async function run() {
  const chromium = await loadChromium();
  const { server, url } = await startStaticServer(DIST_DIR);
  const results = [];
  const consoleErrors = [];
  const pageErrors = [];

  const browser = await chromium.launch({ headless: true });

  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      acceptDownloads: true,
    });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);

    // 1. Check PWA manifest & assets
    const pwaCheck = await page.evaluate(async () => {
      const mRes = await fetch('/manifest.webmanifest');
      const manifest = mRes.ok ? await mRes.json() : null;
      const assets = ['/sw.js', '/icon.svg', '/apple-touch-icon.png', '/pwa-192x192.png', '/pwa-512x512.png', '/pwa-maskable-512x512.png'];
      const statuses = {};
      for (const a of assets) {
        const r = await fetch(a);
        statuses[a] = r.status;
      }
      return { manifestStatus: mRes.status, manifest, statuses };
    });

    const m = pwaCheck.manifest;
    const has192 = m?.icons?.some((i) => i.sizes === '192x192' && i.purpose === 'any');
    const has512 = m?.icons?.some((i) => i.sizes === '512x512' && i.purpose === 'any');
    const hasMaskable = m?.icons?.some((i) => i.sizes === '512x512' && i.purpose === 'maskable');
    const allAssets200 = Object.values(pwaCheck.statuses).every((s) => s === 200);
    assert(
      pwaCheck.manifestStatus === 200 &&
        m?.id === '/' &&
        m?.short_name?.length <= 12 &&
        m?.display === 'standalone' &&
        has192 &&
        has512 &&
        hasMaskable &&
        allAssets200,
      `manifest=${pwaCheck.manifestStatus}, short_name="${m?.short_name}", icons(192/512/maskable)=${has192}/${has512}/${hasMaskable}, assets=${JSON.stringify(pwaCheck.statuses)}`,
      results,
      'PWA manifest & precached assets',
    );

    // 2. Switch to Reference view (Alt+3) and load sample PDF worksheet
    await page.keyboard.press('Alt+3');
    await page.waitForTimeout(450);

    const sampleBtn = page.getByRole('button', { name: /Sample|Load sample|worksheet/i }).first();
    if (await sampleBtn.isVisible().catch(() => false)) {
      await sampleBtn.click();
      await page.waitForTimeout(1000);
    }

    // 3. Responsive width QA in Reference single view at 360, 480, 600, 900, 1280 px
    const widths = [360, 480, 600, 900, 1280];
    for (const w of widths) {
      await page.setViewportSize({ width: w, height: 800 });
      await page.waitForTimeout(250);

      // Dismiss mobile bottom-sheet backdrop if an open side panel covers the viewport
      const sheetBackdrop = page.locator('div.fixed.inset-0.bg-black\\/35').first();
      if (await sheetBackdrop.isVisible().catch(() => false)) {
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
      }

      // Ensure Read mode (either inline switch or via overflow menu)
      const readBtn = page.locator('.ref-panel-container button', { hasText: /^Read$/ }).first();
      if (await readBtn.isVisible().catch(() => false)) {
        await readBtn.click();
        await page.waitForTimeout(150);
      } else {
        const moreBtnRead = page.locator('.ref-panel-container button[aria-label*="More"]').first();
        if (await moreBtnRead.isVisible().catch(() => false)) {
          await moreBtnRead.click();
          await page.waitForTimeout(120);
          const menuRead = page.getByRole('menuitem', { name: /^Read$/i }).or(page.getByRole('button', { name: /^Read$/i })).first();
          if (await menuRead.isVisible().catch(() => false)) {
            await menuRead.click();
          } else {
            await page.keyboard.press('Escape');
          }
          await page.waitForTimeout(150);
        }
      }

      const readStats = await measureReferenceToolbar(page, `read-${w}`);
      assert(
        readStats.found &&
          readStats.totalHeight <= 88 &&
          readStats.clipped.length === 0 &&
          readStats.overlaps.length === 0 &&
          readStats.untitledIcons.length === 0 &&
          readStats.brHits.length === 0,
        `panelW=${readStats.panelWidth}px, h=${readStats.totalHeight}px, rows=${readStats.toolbarRows}, clipped=${JSON.stringify(readStats.clipped)}, overlaps=${JSON.stringify(readStats.overlaps)}, untitled=${readStats.untitledIcons.length}, brHits=${JSON.stringify(readStats.brHits)}, short=${JSON.stringify(readStats.shortTargets.slice(0, 4))}`,
        results,
        `Reference Read toolbar @ ${w}px`,
      );

      // Switch to Annotate mode (either inline switch or via overflow menu)
      const inlineAnnotate = page.locator('.ref-panel-container button', { hasText: /^Annotate$/ }).first();
      if (await inlineAnnotate.isVisible().catch(() => false)) {
        await inlineAnnotate.click();
      } else {
        const moreBtn = page.locator('.ref-panel-container button[aria-label*="More"]').first();
        if (await moreBtn.isVisible().catch(() => false)) {
          await moreBtn.click();
          await page.waitForTimeout(120);
          const menuAnnotate = page.getByRole('menuitem', { name: /Annotate/i }).or(page.getByRole('button', { name: /Annotate/i })).first();
          if (await menuAnnotate.isVisible().catch(() => false)) {
            await menuAnnotate.click();
          } else {
            await page.keyboard.press('Escape');
          }
        }
      }
      await page.waitForTimeout(220);

      const annStats = await measureReferenceToolbar(page, `annotate-${w}`);
      assert(
        annStats.found &&
          annStats.totalHeight <= 88 &&
          annStats.clipped.length === 0 &&
          annStats.overlaps.length === 0 &&
          annStats.brHits.length === 0,
        `panelW=${annStats.panelWidth}px, h=${annStats.totalHeight}px, rows=${annStats.toolbarRows}, clipped=${JSON.stringify(annStats.clipped)}, overlaps=${JSON.stringify(annStats.overlaps)}, brHits=${JSON.stringify(annStats.brHits)}, short=${JSON.stringify(annStats.shortTargets.slice(0, 4))}`,
        results,
        `Reference Annotate toolbar @ ${w}px`,
      );

      if (w === 360 || w === 480 || w === 600 || w === 900) {
        await page.screenshot({ path: path.join(SHOT_DIR, `ref-annotate-${w}.png`) });
      }
    }

    // 4. Test Alt+T collapse/restore & persistence across reload
    await page.setViewportSize({ width: 900, height: 800 });
    await page.waitForTimeout(200);
    // Ensure annotate bars visible before pressing Alt+T
    await page.keyboard.press('Alt+t');
    await page.waitForTimeout(250);
    const collapsedStats = await measureReferenceToolbar(page, 'collapsed');
    await page.screenshot({ path: path.join(SHOT_DIR, 'ref-collapsed-900.png') });
    assert(
      collapsedStats.found && collapsedStats.totalHeight <= 36,
      `After Alt+T: height=${collapsedStats.totalHeight}px, rows=${collapsedStats.toolbarRows}`,
      results,
      'Alt+T collapses Reference bars to slim strip',
    );

    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    const persistedStats = await measureReferenceToolbar(page, 'persisted-collapsed');
    assert(
      persistedStats.found && persistedStats.totalHeight <= 36,
      `After reload: height=${persistedStats.totalHeight}px, rows=${persistedStats.toolbarRows}`,
      results,
      'Reference collapsed bar state persists across reload',
    );

    await page.keyboard.press('Alt+t');
    await page.waitForTimeout(250);
    const restoredStats = await measureReferenceToolbar(page, 'restored');
    assert(
      restoredStats.found && restoredStats.totalHeight >= 40 && restoredStats.totalHeight <= 88,
      `After second Alt+T: height=${restoredStats.totalHeight}px, rows=${restoredStats.toolbarRows}`,
      results,
      'Alt+T restores Reference bars within 88px',
    );

    // 5. Split layout: drag divider, double-click reset, swap sides, maximize/restore
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(250);
    // Open Layout menu in Reference toolbar and pick Reference + Writing
    const layoutBtn = page.locator('.ref-panel-container button[aria-label*="Layout" i]').first();
    await layoutBtn.click();
    await page.waitForTimeout(150);
    const refWritingOpt = page.getByRole('menuitem', { name: /Reference \+ Writing/i }).or(page.getByRole('button', { name: /Reference \+ Writing/i })).first();
    await refWritingOpt.click();
    await page.waitForTimeout(350);

    const refBoxBefore = await page.locator('.ref-panel-container').boundingBox();
    const splitRefToolbarStats = await measureReferenceToolbar(page, 'split-ref-1280');
    assert(
      splitRefToolbarStats.found &&
        splitRefToolbarStats.totalHeight <= 88 &&
        splitRefToolbarStats.clipped.length === 0 &&
        splitRefToolbarStats.overlaps.length === 0,
      `panelW=${splitRefToolbarStats.panelWidth}px, h=${splitRefToolbarStats.totalHeight}px, clipped=${JSON.stringify(splitRefToolbarStats.clipped)}, overlaps=${JSON.stringify(splitRefToolbarStats.overlaps)}`,
      results,
      'Split Reference+Writing toolbar unclipped @ 1280px',
    );
    const divider = page.locator('[role="separator"]').first();
    const divBox = await divider.boundingBox();
    if (refBoxBefore && divBox) {
      // Grab the separator rail above the centered Swap sides button
      const grabY = divBox.y + divBox.height * 0.2;
      await page.mouse.move(divBox.x + divBox.width / 2, grabY);
      await page.mouse.down();
      await page.mouse.move(divBox.x + divBox.width / 2 - 120, grabY, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(250);
    }
    const refBoxAfterDrag = await page.locator('.ref-panel-container').boundingBox();
    const dragDelta = refBoxBefore && refBoxAfterDrag ? Math.round(refBoxAfterDrag.width - refBoxBefore.width) : 0;
    assert(
      Math.abs(dragDelta) > 60,
      `before=${Math.round(refBoxBefore?.width ?? 0)}px, afterDrag=${Math.round(refBoxAfterDrag?.width ?? 0)}px, delta=${dragDelta}px`,
      results,
      'Split layout divider drag resizes panels',
    );

    // Double-click divider rail (away from Swap button) to reset to 50/50
    const divBox2 = await divider.boundingBox();
    if (divBox2) {
      await page.mouse.dblclick(divBox2.x + divBox2.width / 2, divBox2.y + divBox2.height * 0.2);
      await page.waitForTimeout(250);
    }
    const refBoxReset = await page.locator('.ref-panel-container').boundingBox();
    const resetDelta = refBoxBefore && refBoxReset ? Math.abs(Math.round(refBoxReset.width - refBoxBefore.width)) : 999;
    assert(
      resetDelta <= 30,
      `initial=${Math.round(refBoxBefore?.width ?? 0)}px, afterReset=${Math.round(refBoxReset?.width ?? 0)}px, diff=${resetDelta}px`,
      results,
      'Double-click split divider resets to 50/50',
    );

    // Swap sides
    const swapBtn = page.getByRole('button', { name: /Swap/i }).first();
    const beforeSwapX = Math.round((await page.locator('.ref-panel-container').boundingBox())?.x ?? 0);
    if (await swapBtn.isVisible().catch(() => false)) {
      await swapBtn.click();
      await page.waitForTimeout(250);
    }
    const afterSwapX = Math.round((await page.locator('.ref-panel-container').boundingBox())?.x ?? 0);
    assert(
      Math.abs(afterSwapX - beforeSwapX) > 200,
      `beforeSwapX=${beforeSwapX}px, afterSwapX=${afterSwapX}px`,
      results,
      'Swap sides flips Reference and Writing panel positions',
    );

    await page.screenshot({ path: path.join(SHOT_DIR, 'split-ref-writing-1280.png') });

    // Double-click empty space in Reference Reading bar to maximise, then restore
    const readingBar = page.locator('.ref-panel-container [role="toolbar"][aria-label="Reference reading bar"]').first();
    const widthBeforeMax = Math.round((await page.locator('.ref-panel-container').boundingBox())?.width ?? 0);
    const findBlankBarPoint = async () =>
      readingBar.evaluate((bar) => {
        const br = bar.getBoundingClientRect();
        const kids = Array.from(bar.querySelectorAll('button, input, select')).map((el) => el.getBoundingClientRect());
        for (let x = br.left + 8; x < br.right - 8; x += 6) {
          const hit = kids.some((k) => k.width > 0 && x >= k.left - 2 && x <= k.right + 2);
          if (!hit) return { x, y: br.top + br.height / 2 };
        }
        return { x: br.right - 6, y: br.top + br.height / 2 };
      });
    const pt1 = await findBlankBarPoint();
    await page.mouse.dblclick(pt1.x, pt1.y);
    await page.waitForTimeout(250);
    const widthAfterMax = Math.round((await page.locator('.ref-panel-container').boundingBox())?.width ?? 0);
    const pt2 = await findBlankBarPoint();
    await page.mouse.dblclick(pt2.x, pt2.y);
    await page.waitForTimeout(250);
    const widthAfterRestore = Math.round((await page.locator('.ref-panel-container').boundingBox())?.width ?? 0);
    assert(
      widthAfterMax > widthBeforeMax + 200 && Math.abs(widthAfterRestore - widthBeforeMax) <= 30,
      `before=${widthBeforeMax}px, max=${widthAfterMax}px, restored=${widthAfterRestore}px`,
      results,
      'Double-click panel header maximises and restores',
    );

    // 6. PDF annotation export round-trip
    await page.keyboard.press('Alt+3');
    await page.waitForTimeout(300);
    // Load sample PDF if not loaded after reload
    const sampleBtn2 = page.getByRole('button', { name: /Sample|Load sample|worksheet/i }).first();
    if (await sampleBtn2.isVisible().catch(() => false)) {
      await sampleBtn2.click();
      await page.waitForTimeout(1000);
    }
    // Switch to Annotate and draw a pen stroke
    const inlineAnn2 = page.locator('.ref-panel-container button', { hasText: /^Annotate$/ }).first();
    if (await inlineAnn2.isVisible().catch(() => false)) {
      await inlineAnn2.click();
      await page.waitForTimeout(200);
    }
    const penBtn = page.locator('.ref-panel-container button[aria-label*="Pen" i], .ref-panel-container button[title*="Pen" i]').first();
    if (await penBtn.isVisible().catch(() => false)) {
      await penBtn.click();
      await page.waitForTimeout(150);
    }
    const pdfCanvas = page.locator('.ref-panel-container canvas').first();
    const cBox = await pdfCanvas.boundingBox();
    if (cBox) {
      await page.mouse.move(cBox.x + cBox.width * 0.3, cBox.y + cBox.height * 0.35);
      await page.mouse.down();
      await page.mouse.move(cBox.x + cBox.width * 0.65, cBox.y + cBox.height * 0.45, { steps: 8 });
      await page.mouse.up();
      await page.waitForTimeout(300);
    }
    // Export via File menu
    const fileBtn = page.locator('.ref-panel-container button[aria-label*="File" i], .ref-panel-container button[title*="File" i]').first();
    let exportPassed = false;
    let exportDetail = 'No download captured';
    if (await fileBtn.isVisible().catch(() => false)) {
      await fileBtn.click();
      await page.waitForTimeout(150);
      const exportItem = page.getByRole('menuitem', { name: /Export PDF/i }).or(page.getByRole('button', { name: /Export PDF/i })).first();
      if (await exportItem.isVisible().catch(() => false)) {
        const [download] = await Promise.all([
          page.waitForEvent('download', { timeout: 10000 }),
          exportItem.click(),
        ]);
        const dlPath = await download.path();
        if (dlPath) {
          const bytes = fs.readFileSync(dlPath);
          const header = bytes.subarray(0, 5).toString('ascii');
          const doc = await PDFDocument.load(bytes);
          exportPassed = header === '%PDF-' && doc.getPageCount() >= 1 && bytes.byteLength > 2000;
          exportDetail = `file=${download.suggestedFilename()}, header=${header}, pages=${doc.getPageCount()}, bytes=${bytes.byteLength}`;
        }
      }
    }
    assert(exportPassed, exportDetail, results, 'PDF annotation export round-trip');

    // 7. Zero console/page errors
    assert(
      consoleErrors.length === 0 && pageErrors.length === 0,
      `consoleErrors=${JSON.stringify(consoleErrors)}, pageErrors=${JSON.stringify(pageErrors)}`,
      results,
      'Zero console and page errors',
    );
  } finally {
    await browser.close();
    server.close();
  }

  const passed = results.filter((r) => r.passed).length;
  console.log(`\nSUMMARY: ${passed}/${results.length} passed. Screenshots saved to ${SHOT_DIR}`);
  if (passed !== results.length) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('E2E FATAL:', err);
  process.exit(1);
});
