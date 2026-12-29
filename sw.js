"use strict";

const release = "fe9b6e5c621f2c51";
const versions = {"index.html": "31e4bb53b56c0466309ae22e1ffc2962fa44e6958218ae732bf695ad1a4f2cdc", "atlas.css": "1a1602247ef692f8f6003127328f95729f639ea8488a8ee527248c0a619973a0", "atlas.js": "af98001bd5332f6d059c58216756c682d12ff6ff7f1126a2463009e7c64457fd", "app.js": "9e904a30aa08a7261a1e4115a141dd17f001c3f6fcefe2fa52f101f5c704f780", "data.js": "6c0b4b8e3e06e7910d711f3d3fa859c66bab5eef71b20b428a324371a86c278e", "deutschland.html": "2d09c36b6132bee25922e004ed5ce8082b2a20e67248e6356281be0dfbdec108", "deutschland.css": "6e662e309120a77dc6e1ad19209e8dfbf8ecff9dbcebff956c101daf0e306e65", "deutschland.js": "c43734d9ab47464cfee3880194f75e5033af4a9f2a05346e6d59d3a6335e9012", "de-daten.js": "3302c3d44a8f1bd8d097ec902af2962d632741eef8835cb478ca242f1d2ee2db", "manifest.webmanifest": "a05f1ce6e931cc0190dfde0b49ff7fb76d20248c99964a4201c0f4b94befa676", "icon-180.png": "64ec4e49bf4fb79dae1e4f01f72e9352b9165d3dcd961ddea78af68a4dd05502", "icon-192.png": "0ba18d97405d595b8838de6c79acd2120906b0d9883da9269857221d1ed3bffb", "icon-512.png": "90ca1905342d3b8511f82680c88bda8f3502514c1e3f01940b45cfb366b5bbac"};
const scope = self.registration.scope;
const prefix = "wahlatlas:" + scope + ":";
const cacheName = prefix + release;
const files = versions ? Object.keys(versions) : [
  "index.html","deutschland.html","atlas.css","atlas.js","app.js","data.js",
  "deutschland.css","deutschland.js","de-daten.js","manifest.webmanifest",
  "icon-180.png","icon-192.png","icon-512.png"
];
const paths = new Map(files.map(name => [new URL(name,scope).pathname,name]));
paths.set(new URL(scope).pathname,"index.html");

async function precache(name) {
  const url = new URL(name,scope);
  if (versions) url.searchParams.set("v",versions[name].slice(0,16));
  const response = await fetch(url,{cache:"no-store"});
  if (!response.ok || response.redirected) throw Error("Offline-Datei fehlt: "+name);
  if (versions) {
    const hash = await crypto.subtle.digest("SHA-256",await response.clone().arrayBuffer());
    const hex = Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,"0")).join("");
    if (hex!==versions[name]) throw Error("Versionskonflikt: "+name);
  }
  const cache=await caches.open(cacheName);
  await cache.put(new URL(name,scope),response);
}

// Keep the previous worker active until all its tabs close. A failed install
// never exposes a partially downloaded mix of election data and application code.
self.addEventListener("install",event=>{
  event.waitUntil(Promise.all(files.map(precache)));
});
self.addEventListener("activate",event=>{
  event.waitUntil((async()=>{
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key!==cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch",event=>{
  const request=event.request, url=new URL(request.url);
  const name=paths.get(url.pathname);
  if (request.method!=="GET" || url.origin!==self.location.origin || !name) return;
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    const key=new URL(name,scope);
    if (!versions) {
      // The unversioned development server should reflect local edits immediately.
      try {
        const response=await fetch(request);
        if (response.ok) await cache.put(key,response.clone());
        return response;
      } catch { /* use local snapshot offline */ }
    }
    return await cache.match(key) || fetch(request);
  })());
});
