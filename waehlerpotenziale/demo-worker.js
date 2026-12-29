const release="d3189e78fdc85880484a50efce32b5208cac22cd39e5d5514f450bd38054cf5f", files={"atlas.css": "861db4c92ddbe519e5592fb80de6ad9bfa51f213afe52b7e543ff5112c680b15", "plan.css": "2bb351954dd874dcf7aa036e91697ce89ffdf893e37a48221b1d03e328513d69", "reports.css": "1a5c5a2f226d43abc7d0a3f7a8fdea6c0ebc5a10f455a9d46ad7c1f34aa29e43", "charts.css": "61a293603b7bb406eaaafbde821cc2a60916c4b45a110591e95a696c7c1e37b0", "mobile.css": "daddcd2795214df6024058b540f145723b15ff46c6dca3588c6fb6d6c21b8881", "mobile.js": "750d1e9ce29b7ae3e05800cf1ee997a16d8949a364dbcf71b79464a9b873e14f", "charts.js": "a9e578947accbf1b67ea373293780b01adaa1a8fc01cc64ec785994bc2524003", "reports.js": "9fd708b59d65c54f7642c2fd91ff653f90c110b34703d79e3408431a792cb10a", "wk.js": "24960f68b5e0b97d943c47de6f1a2da89b593e619b10566ad9a259d0bd17875d", "plan.js": "956818738bc9840134695fd77b6e2ecbf1b2cc9bfc41af8fbebe514eb9bdf1e9", "install.js": "be5a2783f2611fa40aa807f7392a170fc0d66c603c87472a139e6b0d7b9909a6", "demo-180.png": "f6e0979407f6d7e7148c7144056d4ec1b9c1eb3bd9adfdf7c07d72a07550439a", "demo-192.png": "d4248055b913d02265be116eaaf00e6fef9b887ba325a8f278e77bd46b8ad190", "demo-512.png": "0fda3e229b8015f9e11f8ed27f18b0e08f3d05c855d0fd570da21a64b93beb94", "index.html": "baa21d9c1e1a5e558542e13c64ab7b260cdc51d9b80052c126f810eca1d6d527", "testdaten.js": "b21783578e61a8708083de836554e8eb64bae5f63971b3175f73ae29ce1dc7da", "demo.webmanifest": "54800cb36f69f4bb403f1d5347b82317fc24b29ff02e34f4687764c74b56483a"};
// The demo server prepends release and files. Only verified demo responses enter this cache.
const prefix = "waehlerpotenziale:" + self.registration.scope + ":";
const cacheName = prefix + release;
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    try {
      for (const [url, expected] of Object.entries(files)) {
        const response = await fetch(url, {cache:"no-store", redirect:"error"});
        if (!response.ok) throw Error(url);
        const digest = await crypto.subtle.digest("SHA-256", await response.clone().arrayBuffer());
        const hash = Array.from(new Uint8Array(digest), b=>b.toString(16).padStart(2,"0")).join("");
        if (hash !== expected) throw Error(url);
        await cache.put(url, response);
      }
    } catch (error) {
      await caches.delete(cacheName);
      throw error;
    }
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request, url = new URL(request.url);
  if (!url.href.startsWith(self.registration.scope)) return;
  const key = url.pathname.slice(new URL(self.registration.scope).pathname.length) || "index.html";
  if (request.method !== "GET" || url.origin !== self.location.origin ||
      !Object.hasOwn(files, key) || request.headers.has("range")) return;
  event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(key)) || fetch(request)));
});
