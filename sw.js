"use strict";

const release = "1735a378d223d478";
const versions = {"index.html": "0ee8a05742c8dc8282e9a775e99cdee50d3d6d71a397a4ffd32cc344616a31e8", "atlas.css": "861db4c92ddbe519e5592fb80de6ad9bfa51f213afe52b7e543ff5112c680b15", "atlas.js": "de6d637a9f21396b4494d1762c6aef8b8f81c95fc1145cbf8617bc4a8d4ee909", "app.js": "9e904a30aa08a7261a1e4115a141dd17f001c3f6fcefe2fa52f101f5c704f780", "data.js": "6c0b4b8e3e06e7910d711f3d3fa859c66bab5eef71b20b428a324371a86c278e", "deutschland.html": "e671cdbd7edbe3ee99de50695bec6695e1080e360d98db41f6c0b2dfe7ac6475", "deutschland.css": "102e20f370f188de087d5ae0af8aa88796312ccc5238ac4bdf95ebc6a112d21f", "deutschland.js": "45ed48532f83a7c80b73ae1f6b103ca9f2c8a908f6f75a2d8df71fa3a87f5160", "de-daten.js": "3302c3d44a8f1bd8d097ec902af2962d632741eef8835cb478ca242f1d2ee2db", "manifest.webmanifest": "a05f1ce6e931cc0190dfde0b49ff7fb76d20248c99964a4201c0f4b94befa676", "icon-180.png": "64ec4e49bf4fb79dae1e4f01f72e9352b9165d3dcd961ddea78af68a4dd05502", "icon-192.png": "0ba18d97405d595b8838de6c79acd2120906b0d9883da9269857221d1ed3bffb", "icon-512.png": "90ca1905342d3b8511f82680c88bda8f3502514c1e3f01940b45cfb366b5bbac"};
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
