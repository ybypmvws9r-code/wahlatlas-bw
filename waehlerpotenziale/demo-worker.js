const release="6866eff9071584e87e02ca9a2e2fca46aeb45be70498480c1173a4a417d55ae7", files={"atlas.css":"861db4c92ddbe519e5592fb80de6ad9bfa51f213afe52b7e543ff5112c680b15","mobile.css":"1148f840e98e9759157a444ceebfd4c993626c8c39658b9eec7b5ba755e3d47f","plan.css":"2bb351954dd874dcf7aa036e91697ce89ffdf893e37a48221b1d03e328513d69","reports.css":"1a5c5a2f226d43abc7d0a3f7a8fdea6c0ebc5a10f455a9d46ad7c1f34aa29e43","demo-180.png":"f6e0979407f6d7e7148c7144056d4ec1b9c1eb3bd9adfdf7c07d72a07550439a","demo-192.png":"d4248055b913d02265be116eaaf00e6fef9b887ba325a8f278e77bd46b8ad190","demo-512.png":"0fda3e229b8015f9e11f8ed27f18b0e08f3d05c855d0fd570da21a64b93beb94","demo.webmanifest":"35ed32e3a81cc2a6d830111cf8522b674efcbce795e2d1cb7c204444d3cf6dae","index.html":"53be308d28e7b97eb5a2fda9f31ad4c700b51638f478d74291578da418116817","install.js":"862cbeb627283bcdc968102a9ab88ae71685c34ef160f8fe192b35939607e3d9","mobile.js":"3490e69fa031bf7c65fc2673e3934b75f251c7b166485739c7bbb08bb3d7f173","reports.js":"e0ae10f09b76822a0cf102612a4b2a84503c722596f364dd19d510aca52884dc","results.js":"a4a099fd24b918c1d743fe4d72e741d8672897ed0410406269ca41b250d02935","../de-daten.js":"3302c3d44a8f1bd8d097ec902af2962d632741eef8835cb478ca242f1d2ee2db"};
// The release includes the shared election file from the parent atlas.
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
  const scope = new URL(self.registration.scope);
  const key = url.pathname === new URL("../de-daten.js", scope).pathname ? "../de-daten.js" :
    url.href.startsWith(scope.href) ? url.pathname.slice(scope.pathname.length) || "index.html" : "";
  if (request.method !== "GET" || url.origin !== self.location.origin ||
      !Object.hasOwn(files, key) || request.headers.has("range")) return;
  event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(key)) || fetch(request)));
});
