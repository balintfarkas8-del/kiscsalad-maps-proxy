/* ============================================================
   Kiscsalád on Tour – Google Maps lista beolvasó proxy
   ------------------------------------------------------------
   Megnyit egy megosztott Google Maps lista linket fej nélküli
   böngészővel, kiolvassa a helyeket, geokódolja őket (lat/lng),
   és JSON-ban visszaadja az appnak.

   Indítás:  npm install  &&  npm start
   Hívás:    GET /import?url=<google maps lista link>
   ============================================================ */
const express = require("express");
const cors = require("cors");
const { chromium } = require("playwright");

const app = express();
app.use(cors());                       // engedélyezi, hogy a webapp hívja
const PORT = process.env.PORT || 8080;

let browserPromise = null;
function getBrowser() {
  if (!browserPromise) {
    browserPromise = chromium.launch({
      args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"]
    });
  }
  return browserPromise;
}

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
           "(KHTML, like Gecko) Chrome/124.0 Safari/537.36";

/* egyszerű geokódolás Nominatim-mal, a térkép közepéhez igazítva */
async function geocode(q, center) {
  let u = "https://nominatim.openstreetmap.org/search?format=json&limit=1&q=" + encodeURIComponent(q);
  if (center && center.length === 2) {
    const [lat, lng] = center, d = 0.6;
    u += `&viewbox=${lng - d},${lat + d},${lng + d},${lat - d}&bounded=0`;
  }
  try {
    const r = await fetch(u, { headers: { "User-Agent": "kiscsalad-on-tour/1.0 (proxy)" } });
    const j = await r.json();
    if (j && j[0]) return { lat: +j[0].lat, lng: +j[0].lon, address: j[0].display_name };
  } catch (e) {}
  return null;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

app.get("/health", (req, res) => res.json({ ok: true }));

app.get("/import", async (req, res) => {
  const url = req.query.url;
  if (!url) return res.status(400).json({ error: "Hiányzó 'url' paraméter." });

  let ctx;
  try {
    const browser = await getBrowser();
    ctx = await browser.newContext({ locale: "hu-HU", userAgent: UA, viewport: { width: 1280, height: 1400 } });
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });

    /* sütibanner / hozzájárulás elfogadása, ha van */
    for (const sel of [
      'button[aria-label*="Accept"]', 'button[aria-label*="Elfogad"]',
      'button:has-text("Elfogadom")', 'button:has-text("Az összes elfogadása")',
      'form[action*="consent"] button', 'button:has-text("Accept all")'
    ]) {
      try { const b = await page.$(sel); if (b) { await b.click({ timeout: 2500 }); break; } } catch (e) {}
    }

    /* a lista elemeinek betöltése */
    const feedSel = '[role="feed"]';
    await page.waitForSelector(feedSel, { timeout: 20000 }).catch(() => {});
    /* görgetés, hogy minden elem betöltődjön */
    try {
      await page.evaluate(async (sel) => {
        const feed = document.querySelector(sel); if (!feed) return;
        let last = 0;
        for (let i = 0; i < 25; i++) {
          feed.scrollTop = feed.scrollHeight;
          await new Promise(r => setTimeout(r, 450));
          if (feed.scrollHeight === last) break;
          last = feed.scrollHeight;
        }
      }, feedSel);
    } catch (e) {}

    const title = (await page.title() || "").replace(/ – Google.*/i, "").trim();
    const finalUrl = page.url();
    const cm = finalUrl.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    const center = cm ? [parseFloat(cm[1]), parseFloat(cm[2])] : null;

    /* nevek kinyerése – több stratégiával, mert a Google DOM-ja változik */
    let names = await page.$$eval('[role="feed"]', feeds => {
      const f = feeds[0]; if (!f) return [];
      const out = [];
      // 1) hely-címsorok (a leggyakoribb)
      f.querySelectorAll('.fontHeadlineSmall').forEach(e => { const t = (e.textContent || '').trim(); if (t) out.push(t); });
      // 2) tartalék: linkek / cikkek aria-label-je
      if (!out.length) {
        f.querySelectorAll('a[aria-label], [role="article"][aria-label]').forEach(e => {
          const t = (e.getAttribute('aria-label') || '').trim(); if (t) out.push(t);
        });
      }
      return out;
    });
    /* tartalék az egész oldalon, ha a feed-szelektor nem fogott */
    if (!names.length) {
      names = await page.$$eval('.fontHeadlineSmall', els => els.map(e => (e.textContent || '').trim()).filter(Boolean));
    }
    /* duplikátumok + zaj ki */
    names = [...new Set(names)].filter(n => n && n.length > 1 && !/^Fotó|^Photo|^Eredmények|^Results/i.test(n));

    /* geokódolás (udvarias 1 kérés/sec) */
    const places = [];
    for (const name of names) {
      const g = await geocode(name + (title ? (" " + title) : ""), center) || await geocode(name, center);
      places.push({ name, lat: g ? g.lat : null, lng: g ? g.lng : null, address: g ? g.address : "" });
      await sleep(1100);
    }

    await ctx.close();
    res.json({ title, center, count: places.length, places });
  } catch (e) {
    if (ctx) try { await ctx.close(); } catch (_) {}
    res.status(500).json({ error: String(e && e.message || e) });
  }
});

app.listen(PORT, () => console.log("Maps proxy fut a " + PORT + " porton"));
