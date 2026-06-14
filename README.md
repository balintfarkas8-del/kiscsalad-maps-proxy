# Kiscsalád on Tour – Google Maps lista proxy

Ez egy pici háttérszolgáltatás, ami megnyit egy **megosztott Google Maps lista** linket
egy fej nélküli böngészővel, kiolvassa a helyeket, geokódolja őket, és JSON-ban visszaadja.
Erre azért van szükség, mert a böngészőben futó weboldal **önmagában nem tudja** beolvasni
a Google listákat (CORS-tiltás + a lista csak JavaScripttel jelenik meg).

## Mit csinál

`GET /import?url=<megosztott lista link>` →
```json
{ "title": "Korfu", "count": 18, "places": [
  { "name": "Korfu régi erődje", "lat": 39.62, "lng": 19.92, "address": "..." }
] }
```

A `Kiscsalád on Tour` app `kiscsalad-config.js` fájljában a `proxyUrl`-be írod be a szolgáltatás címét,
és onnantól az import ablakban beillesztheted a megosztott lista linkjét → a helyek automatikusan bekerülnek.

---

## Telepítés – legegyszerűbb út: Render.com (ingyenes)

1. Hozz létre egy ingyenes fiókot a https://render.com oldalon.
2. Tedd fel ezt a `maps-proxy` mappát egy GitHub repóba (vagy húzd be a Render „Deploy from Git” felületén).
3. Render → **New +** → **Web Service** → válaszd a repót.
4. Beállítások:
   - **Runtime / Environment:** `Docker` (a mellékelt `Dockerfile`-t használja – ez tartalmazza a böngészőt).
   - **Instance type:** Free.
5. Deploy. Pár perc múlva kapsz egy címet, pl. `https://kiscsalad-maps-proxy.onrender.com`.
6. Ezt írd be a `kiscsalad-config.js`-be:
   ```js
   proxyUrl: "https://kiscsalad-maps-proxy.onrender.com"
   ```
7. Teszt a böngészőben: `https://...onrender.com/health` → `{"ok":true}`.

> Az ingyenes Render szolgáltatás tétlenség után „elalszik”, az első hívás ezért lassú lehet (30–60 mp).

## Alternatíva: saját gép / VPS (Docker)

```bash
cd maps-proxy
docker build -t maps-proxy .
docker run -p 8080:8080 maps-proxy
# proxyUrl: "http://localhost:8080"   (csak ha az appot is helyben futtatod)
```

## Alternatíva: Docker nélkül, Node-dal

```bash
cd maps-proxy
npm install
npx playwright install --with-deps chromium
npm start            # http://localhost:8080
```

---

## Fontos tudnivalók / korlátok

- **Csak megosztott (publikus) listára működik**, aminek a linkjét bárki meg tudja nyitni.
- A Google időnként **hozzájárulási (cookie) oldalt** vagy más elrendezést mutat; a proxy próbálja kezelni,
  de a Google változtatásai miatt a beolvasás néha eltérhet – ez a megoldás természeténél fogva törékeny.
- A geokódolás ingyenes OpenStreetMap (Nominatim) szolgáltatással történik, ezért elemenként ~1 mp,
  és ritka/duplikált neveknél pontatlan lehet – az appban a „📍 Cím keresése” gombbal finomítható.
- Ne terheld túl: a Nominatimnak van használati korlátja (kis, személyes használatra rendben van).
- Ez kizárólag személyes, családi tervezésre készült.
