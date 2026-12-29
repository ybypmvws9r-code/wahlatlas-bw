"use strict";

// EPSG:25832, the same ETRS89 / UTM zone 32 grid as the national SVG.
function mapPoint(lon,lat,national) {
  if (!national) return [(lon-7.45)*198,(49.85-lat)*300];
  const rad=Math.PI/180, phi=lat*rad;
  const e2=0.0066943800229, ep=e2/(1-e2), sin=Math.sin(phi), cos=Math.cos(phi);
  const a=(lon-9)*rad*cos, t=Math.tan(phi)**2, c=ep*cos*cos;
  const n=6378137/Math.sqrt(1-e2*sin*sin);
  const m=6378137*((1-e2/4-3*e2**2/64-5*e2**3/256)*phi
    -(3*e2/8+3*e2**2/32+45*e2**3/1024)*Math.sin(2*phi)
    +(15*e2**2/256+45*e2**3/1024)*Math.sin(4*phi)
    -35*e2**3/3072*Math.sin(6*phi));
  const x=500000+.9996*n*(a+(1-t+c)*a**3/6+(5-18*t+t*t+72*c-58*ep)*a**5/120);
  const y=.9996*(m+n*Math.tan(phi)*(a*a/2+(5-t+9*c+4*c*c)*a**4/24+
    (61-58*t+t*t+600*c-330*ep)*a**6/720));
  return [310+(x-601000)/1270,(6120000-y)/1270];
}

function locateDistrict(point, districts, municipalities) {
  // Test local geometry, not the current screen bounds: other states may be hidden.
  const ctx = document.createElement("canvas").getContext("2d");
  const wk = Object.keys(districts).find(id =>
    ctx.isPointInPath(new Path2D(districts[id].path),point[0],point[1],"evenodd"));
  if (!wk) return null;
  let ags="", distance=Infinity;
  for (const [id,town] of Object.entries(municipalities)) {
    if (!town.wk.includes(+wk)) continue;
    const d=Math.hypot(point[0]-town.point[0],point[1]-town.point[1]);
    if (d<distance) {distance=d; ags=id;}
  }
  return {wk,ags,distance};
}

let gpsPoint=null, locationRequest=0;
function drawLocation() {
  const layer=$("here");
  if (!gpsPoint) {layer.replaceChildren();return;}
  if (!layer.firstChild) {
    svg("circle",{r:15,fill:"#136cef","fill-opacity":.18},layer);
    svg("circle",{r:8,fill:"#136cef",stroke:"white","stroke-width":3},layer);
  }
  layer.setAttribute("transform","translate("+gpsPoint.join(" ")+") scale("+1/zoom+")");
}

function clearLocation() {
  locationRequest++;
  gpsPoint=null;
  $("here").replaceChildren();
  $("locationBox").hidden=true;
  $("locate").disabled=false;
}

function requestLocation() {
  clearLocation();
  const id=locationRequest;
  const message=text=>{
    $("locationBox").hidden=false;
    $("locationStatus").textContent=text;
    $("locate").disabled=false;
  };
  if (!window.isSecureContext || !navigator.geolocation) {
    message("Standort nicht verfügbar. Öffne den Wahlatlas über HTTPS in deinem Browser.");
    return;
  }
  message("Standort wird ermittelt …");
  $("locate").disabled=true;
  const fail=error=>{
    if (id!==locationRequest) return;
    if (error.code===1) message("Standort nicht freigegeben. Bitte in den Website-Einstellungen erlauben.");
    else if (error.code===3) message("Standortabfrage dauerte zu lange. Bitte erneut versuchen.");
    else message("Standort nicht verfügbar. Prüfe die Ortungsdienste deines Geräts.");
  };
  const success=({coords})=>{
    if (id!==locationRequest) return;
    const {longitude:lon,latitude:lat,accuracy}=coords;
    const outside=germany ? "Standort außerhalb der Deutschlandkarte." :
      "Standort außerhalb der BW-Karte. Bitte zur Deutschlandkarte wechseln.";
    if (!(lon>5 && lon<16 && lat>47 && lat<56)) return message(outside);
    const point=mapPoint(lon,lat,germany);
    const match=locateDistrict(point,areas,towns);
    if (!match) return message(outside);
    const {wk,ags,distance}=match;
    // Keep an imprecise fix from looking like a precise municipal match.
    const town=accuracy<=5000 ? ags : "";
    selectPlace(wk,town);
    gpsPoint=point;
    [cx,cy]=point;
    const units=germany ? 1270 : 370;
    zoom=Math.min(germany ? 45 : 14,225/Math.max(1,accuracy/units,town ? distance : 0));
    view();
    const label=town ? "Nächster Mittelpunkt im WK: "+towns[town].name : "Ungenau · nur Wahlkreis "+code(wk);
    message("Mein Standort (±"+number(Math.round(accuracy))+" m) · "+label);
    $("canvas").scrollIntoView({block:"center"});
  };
  try {
    navigator.geolocation.getCurrentPosition(success,fail,{enableHighAccuracy:true,maximumAge:60000,timeout:15000});
  } catch {fail({code:2});}
}

function setupApp() {
  $("locate").onclick=requestLocation;
  $("clearLocation").onclick=clearLocation;
  const install=$("install"), status=$("offlineStatus");
  const standalone=()=>window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  let prompt=null;
  const installed=()=>{prompt=null;install.textContent="App-Info";};
  if (standalone()) installed();
  window.addEventListener("beforeinstallprompt",event=>{
    event.preventDefault();
    if (!standalone()) prompt=event;
  });
  window.addEventListener("appinstalled",installed);
  install.onclick=async()=>{
    if (!prompt) return $("appHelp").showModal();
    const event=prompt;
    prompt=null;
    try {
      await event.prompt();
      if ((await event.userChoice).outcome==="accepted") installed();
    } catch { $("appHelp").showModal(); }
  };
  if (location.protocol==="file:" || !window.isSecureContext || !("serviceWorker" in navigator)) {
    status.textContent="Die Offline-App benötigt einen unterstützten Browser und eine sichere Webadresse.";
    $("onlineLink").hidden=false;
    return;
  }
  navigator.serviceWorker.register("./sw.js",{scope:"./",updateViaCache:"none"})
    .then(registration=>{
      const check=()=>{
        if (registration.waiting && navigator.serviceWorker.controller) {
          status.textContent="Neue Version bereit. Schließe alle Wahlatlas-Fenster und öffne die App erneut.";
        } else if (registration.active) {
          status.textContent="Offline verfügbar · Deutschland und Baden-Württemberg";
        } else if (!registration.installing) {
          status.textContent="Offline-Speicherung fehlgeschlagen. Bitte online neu laden.";
        }
      };
      const watch=()=>registration.installing?.addEventListener("statechange",check);
      registration.addEventListener("updatefound",watch);
      watch();
      check();
      navigator.serviceWorker.ready.then(check);
    }).catch(()=>{status.textContent="Offline-Speicherung nicht verfügbar. Bitte online neu laden.";});
}
