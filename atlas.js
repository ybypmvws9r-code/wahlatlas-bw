"use strict";
const $ = id => document.getElementById(id);
const germany = !!window.DE;
if (!window.ATLAS && !germany) {
  $("error").hidden = false;
  throw Error("data.js fehlt");
}
let areas, towns, state, years, federal;
const parties = germany ? deParties() : [
  ["gruene","GRÜNE","#007556"], ["cdu","CDU","#253746"],
  ["afd","AfD","#006bb4"], ["spd","SPD","#c52332"],
  ["fdp","FDP","#996902"], ["linke","Die Linke","#ad2366"]
];
const places = (window.DE || window.ATLAS).towns;
const townsAZ = Object.keys(places).sort((a,b) => places[a].name.localeCompare(places[b].name, "de"));
const number = n => n.toLocaleString("de-DE");
const decimal = n => n.toLocaleString("de-DE", {minimumFractionDigits:1, maximumFractionDigits:1});
const pct = n => n == null ? "–" : decimal(n) + " %";
const delta = n => n == null ? "–" : (n >= .05 ? "+" : "") + decimal(Math.abs(n)<.05 ? 0 : n);
const sign = n => n >= .05 ? "up" : n <= -.05 ? "down" : "";
const code = id => String(id).padStart(germany ? 3 : 2, "0");
const wkTitle = id => code(id) + " · " + areas[id].name;
const selected = (button, on) => button.setAttribute("aria-pressed", String(on));
const ui = {};
const phone = matchMedia("(max-width: 760px)");
let compactAges = phone.matches;
let zoom = 1, cx = 310, cy = 355;
const ballot = y => ui.first && (federal || y === "2026") ? y+"e" : y;
const currentYear = () => ballot(ui.year);
const current = () => towns[ui.ags] || areas[ui.wk] || window.DE?.states[ui.land] || {votes:state};
const part = () => parties[ui.party];
// An individual year's total may include mail even when the comparison cannot.
function resultVotes(area, key, compare = false) {
  if (!area.urn) return area.votes[key];
  if (compare && area.urn[currentYear()] && area.urn[ballot(ui.compare)]) return area.urn[key];
  return area.votes[key] || area.urn[key];
}
const share = (area, year, party = ui.party, compare = false) => {
  const v = resultVotes(area,year,compare);
  return !v || v[party+1] == null ? null : v[party+1] * 100 / v[0];
};
function difference(area, party = ui.party) {
  const a = share(area, currentYear(), party, true), b = share(area, ballot(ui.compare), party, true);
  return a == null || b == null ? null : a-b;
}
const isDelta = () => ui.mode === "delta";
const mapValue = area => isDelta() ? difference(area) : share(area,currentYear());
const svg = (tag, attrs, parent) => {
  const el = document.createElementNS("http://www.w3.org/2000/svg",tag);
  for (const [k,v] of Object.entries(attrs)) el.setAttribute(k,v);
  parent.append(el);
  return el;
};

function restore() {
  const params = new URLSearchParams(location.hash.slice(1));
  configure(germany || params.get("wahl") === "btw");
  ui.year = years.includes(params.get("jahr")) ? params.get("jahr") : years.at(-1);
  ui.first = (federal || ui.year === "2026") && params.get("stimme") === "1";
  ui.compare = params.get("vergleich");
  const index = parties.findIndex(p => p[0] === params.get("partei"));
  ui.party = index >= 0 ? index : germany ? 2 : 0;
  ui.wk = Object.hasOwn(areas, params.get("wk")) ? params.get("wk") : "";
  ui.ags = Object.hasOwn(towns, params.get("ags")) ? params.get("ags") : "";
  if (ui.ags && !towns[ui.ags].wk.includes(+ui.wk)) ui.wk = townDistrict(ui.ags);
  if (germany) deRestore(params);
  ui.mode = params.get("karte") === "delta" ? "delta" : "anteil";
  render(true);
}

function townDistrict(id) {
  const ids = towns[id]?.wk;
  return ids?.length === 1 ? String(ids[0]) : "";
}

function chooseElection(bt) {
  if (bt === federal) return;
  configure(bt);
  Object.assign(ui,{year:years.at(-1),compare:"2021",wk:townDistrict(ui.ags),first:false});
  render(true);
}

function showYear(y) {
  if (ui.year !== y) {
    ui.year = y;
    if (!federal) ui.first = false;
    ui.compare = years[years.indexOf(y)-1] ?? years[1];
    render();
  }
}

function selectPlace(wk, ags = "") {
  if (germany) {
    if (ags && !towns[ags].wk.includes(+wk)) wk = townDistrict(ags);
    ui.land = ags.slice(0,2) || areas[wk]?.land || ui.land;
    if (wk || ags) ui.dots = true;
  }
  ui.wk = String(wk);
  ui.ags = ags;
  if (ags && phone.matches) $("filterToggle").setAttribute("aria-expanded","false");
  $("tip").hidden = true;
  render(true);
}

function options(id, values, active) {
  $(id).replaceChildren(...values.map(([value, name]) => new Option(name, value)));
  $(id).value = active;
}
function render(refit = false) {
  if (refit) clearLocation();
  if (!years.includes(ui.compare) || ui.compare === ui.year) ui.compare = years[years.indexOf(ui.year)-1] ?? years[1];
  const params = new URLSearchParams({jahr:ui.year, vergleich:ui.compare, partei:part()[0]});
  if (federal) params.set("wahl","btw");
  if (ui.first) params.set("stimme","1");
  if (ui.wk) params.set("wk",ui.wk);
  if (ui.ags) params.set("ags",ui.ags);
  if (isDelta()) params.set("karte","delta");
  if (germany) deFilters(params);
  try { history.replaceState(null, "", "#" + params); } catch { /* Local previews may restrict history. */ }
  document.documentElement.style.setProperty("--party", part()[2]);
  $("party").value = ui.party;
  $("wk").value = ui.wk;
  if (!germany) {
    options("compare", years.filter(y => y !== ui.year).map(y => [y,(federal ? "BTW " : "LTW ") + y]),ui.compare);
    $("compare").disabled = federal;
    const ids = townsAZ.filter(id => !ui.wk || towns[id].wk.includes(+ui.wk));
    options("town", [["", "Alle (" + number(ids.length) + ")"], ...ids.map(id =>
      [id, towns[id].name + (ui.wk ? "" : " · WK " + towns[id].wk.map(code).join("/"))])],ui.ags);
  }
  for (const b of $("years").children) selected(b, b.textContent === ui.year);
  for (const b of $("mode").children) selected(b, b.dataset.mode === ui.mode);
  for (const b of $("vote").children) selected(b, ui.first === (b.dataset.type === "erst"));
  $("vote").hidden = !federal && ui.year !== "2026";
  $("back").hidden = !ui.wk && !ui.ags;
  $("back").textContent = ui.ags && ui.wk ? "Zum Wahlkreis" : "Landesansicht";
  drawResults();
  drawMap(refit);
  if (germany) deDetails();
  drawProfile();
  $("filterName").textContent = $("place").textContent;
  $("mapPlace").textContent = $("place").textContent;
  const value = mapValue(current());
  const score = value == null ? "–" : isDelta() ? delta(value)+" PP" : pct(value);
  const basis = germany && ui.ags && deUrn(current()) ? "Nur Urne · " : "";
  $("mapScore").textContent = basis + score + " · Ergebnis →";
  $("mapProfile").hidden = !ui.ags;
}

const mapDialog = $("mapDialog");
function closeMap() {
  if (!mapDialog.open) return;
  mapDialog.close();
  $("layout").prepend($("mapCard"));
  $("fullMap").textContent = "Vollbild";
  $("fullMap").focus({preventScroll:true});
}
$("fullMap").onclick = () => {
  if (mapDialog.open) return closeMap();
  mapDialog.append($("mapCard"));
  $("fullMap").textContent = "Fertig";
  mapDialog.showModal();
  $("fullMap").focus({preventScroll:true});
};
mapDialog.oncancel = e => { e.preventDefault(); closeMap(); };
phone.onchange = () => {
  if (!phone.matches) closeMap();
  compactAges = phone.matches;
  if (ui.ags) drawAges(places[ui.ags]);
  else delete $("profile").dataset.ags;
  if (germany) pointScale=null;
  view();
};
$("filterToggle").onclick = () => {
  const expanded = $("filterToggle").getAttribute("aria-expanded") === "true";
  $("filterToggle").setAttribute("aria-expanded",String(!expanded));
};
function jumpTo(id) {
  closeMap();
  $(id).focus({preventScroll:true});
  $(id).scrollIntoView({block:"start"});
}
$("mapResult").onclick = () => jumpTo("results");
$("toProfile").onclick = $("mapProfile").onclick = () => jumpTo("profile");
$("toMap").onclick = () => {
  if (phone.matches) return jumpTo("mapCard");
  $("toProfile").focus({preventScroll:true});
  $("canvas").scrollIntoView({block:"center"});
};

function profileRow(parent,label,value,code) {
  const row = document.createElement("div");
  const dt = document.createElement("dt"), dd = document.createElement("dd");
  dt.textContent = label;
  dd.textContent = value || "Keine Angabe";
  if (code) {
    const tag = document.createElement("span");
    tag.textContent = code;
    dd.append(" ",tag);
  }
  row.append(dt,dd);
  parent.append(row);
}

function drawProfile() {
  const panel = $("profile");
  panel.hidden = $("toProfile").hidden = !ui.ags;
  if (!ui.ags || panel.dataset.ags === ui.ags) return;
  panel.dataset.ags = ui.ags;
  // BW shares one profile per AGS across the state and federal election views.
  const town = places[ui.ags], labels = (window.DE || window.ATLAS).classifications;
  $("profileName").textContent = town.name;
  const facts = $("facts"), structure = $("structure");
  facts.replaceChildren();
  profileRow(facts,"Einwohner",number(town.population));
  profileRow(facts,"Frauenanteil",pct(100*town.female/town.population));
  profileRow(facts,"Einwohner/km²",decimal(town.population/town.size));
  profileRow(facts,"Fläche",number(town.size)+" km²");
  structure.replaceChildren();
  const land = germany ? DE.states[ui.ags.slice(0,2)].name : "Baden-Württemberg";
  profileRow(structure,"Bundesland",land);
  profileRow(structure,"AGS",ui.ags);
  for (const [key,label] of [["aav","Arbeitsmarkt · AAV"],["gtu","Gemeindetyp · GTU"],
                             ["fua","Stadtregion · FUA"],["dug","Besiedlung · DUG"]]) {
    const code = town.types[key];
    profileRow(structure,label,labels[key][code],code);
  }
  drawAges(town);
}

function ageGroups(ages,compact) {
  const starts = [0,3,6,10,15,18,20,25,30,35,40,45,50,55,60,65,75];
  const bounds = compact ? [0,18,30,50,65] : starts;
  return bounds.map((from,i) => {
    const to = bounds[i+1];
    const group = ages.slice(starts.indexOf(from),to ? starts.indexOf(to) : ages.length);
    const [men,women] = group.reduce(([m,w],[a,b]) => [m+a,w+b],[0,0]);
    return {men,women,label:to ? from+"–"+(to-1) : from+"+"};
  });
}

function drawAges(town) {
  const chart = $("ages"), detail = $("ageDetail");
  chart.replaceChildren();
  chart.hidden = $("ageKey").hidden = $("ageMode").hidden =
    $("agePrev").hidden = $("ageNext").hidden = !town.ages;
  if (!town.ages) {
    detail.textContent = "Für diese Gemeinde liegt keine passende Altersverteilung vor.";
    return;
  }
  const groups = ageGroups(town.ages,compactAges);
  const totals = groups.map(({men,women}) => men+women);
  chart.classList.toggle("compact",compactAges);
  [...$("ageMode").children].forEach((button,i) => {
    selected(button,compactAges === (i===0));
    button.onclick = () => { compactAges = i===0; drawAges(town); };
  });
  const peak = Math.max(...totals);
  const step = 10 ** Math.floor(Math.log10(peak));
  const ceiling = Math.ceil(peak/step*2)*step/2;
  const axis = document.createElement("div");
  axis.className = "age-axis";
  for (const tick of [ceiling,ceiling/2,0]) {
    const label = document.createElement("span");
    label.textContent = number(tick);
    axis.append(label);
  }
  chart.append(axis);
  const plot = document.createElement("div");
  plot.className = "age-plot";
  chart.append(plot);
  const highlight = button => {
    plot.querySelector(".highlight")?.classList.remove("highlight");
    button.classList.add("highlight");
    detail.textContent = button.getAttribute("aria-label");
    $("agePrev").disabled = !button.previousElementSibling;
    $("ageNext").disabled = !button.nextElementSibling;
  };
  $("agePrev").onclick = () => highlight(plot.querySelector(".highlight").previousElementSibling);
  $("ageNext").onclick = () => highlight(plot.querySelector(".highlight").nextElementSibling);
  groups.forEach(({men,women,label},i) => {
    const b = document.createElement("button");
    b.innerHTML = "<i></i><i></i><span></span>";
    b.children[0].style.height = 100*men/ceiling+"%";
    b.children[1].style.height = 100*women/ceiling+"%";
    b.lastChild.textContent = label;
    b.setAttribute("aria-label",label+" Jahre · "+number(totals[i])+" Personen ("+
      pct(100*totals[i]/town.population)+") · Männer: "+number(men)+" · Frauen: "+number(women));
    b.onpointerenter = e => { if (e.pointerType === "mouse") highlight(b); };
    b.onfocus = b.onclick = () => highlight(b);
    plot.append(b);
  });
  highlight(plot.children[totals.indexOf(peak)]);
}

function drawResults() {
  const a = current(), v = resultVotes(a,currentYear(),isDelta()), n = share(a,currentYear(),ui.party,isDelta()), d = difference(a);
  $("place").textContent = a.name || (germany ? "Deutschland" : "Baden-Württemberg");
  $("level").textContent = ui.ags ? "Gemeinde · WK " + a.wk.map(code).join(" / ") :
    ui.wk ? "Wahlkreis " + code(ui.wk) : "Landesübersicht";
  $("active").textContent = part()[1] + " · " + ui.year;
  $("base").textContent = ui.compare + " · " + pct(share(a,ballot(ui.compare),ui.party,true));
  $("score").textContent = n == null ? (v ? "Nicht angetreten" : "Keine sichere Zuordnung") : pct(n);
  $("score").classList.toggle("missing", n == null);
  $("change").className = sign(d);
  $("change").textContent = d == null ? "–" : delta(d) + " PP";
  $("change").title = "Veränderung in Prozentpunkten";
  $("count").textContent = n == null ? "" : number(v[ui.party+1]) + " von " + number(v[0]) + " gültigen Stimmen";
  $("diff").textContent = "Δ zu " + ui.compare + " · PP";
  const order = parties.map((p,i) => [i, share(a,currentYear(),i,isDelta()), difference(a,i)])
                       .sort((a,b) => (b[1] ?? -1) - (a[1] ?? -1));
  const max = Math.max(40,order[0][1] || 0);
  for (const [i,value,change] of order) {
    const b = $("bar"+i);
    selected(b, i === ui.party);
    b.querySelector("i").style.width = (value || 0) * 100 / max + "%";
    b.children[2].textContent = pct(value);
    b.children[3].className = sign(change);
    b.children[3].textContent = delta(change);
    b.title = parties[i][1] + " " + ui.compare + " · " + pct(share(a,ballot(ui.compare),i,true));
    $("bars").append(b);
  }
  $("history").textContent = part()[1] + " im Zeitverlauf";
  const values = years.map(y => share(a,ballot(y),ui.party,true));
  const peak = Math.max(1,...values);
  years.forEach((y,i) => {
    const b = $("trend").children[i];
    selected(b, ui.year === y);
    b.querySelector("b").textContent = pct(values[i]);
    b.querySelector("i").style.height = 100 * (values[i] || 0) / peak + "%";
    b.title = values[i] != null ? y : resultVotes(a,ballot(y),true) ? "Nicht angetreten" : "Keine sichere Zuordnung";
  });
  const notes = [];
  if (ui.ags && a.wk.length > 1) notes.push("Das Ergebnis umfasst die gesamte Stadt über alle Wahlkreise.");
  if (germany) return;
  if (federal) {
    const missing = years.filter(y => !a.votes[y]);
    if (missing.length) notes.push(missing.join(" und ") + ": Gemeinsame Briefwahl, kein separates Gemeindeergebnis.");
    if (ui.first && a.votes["2025e"]?.[1] === null) notes.push("Pforzheim: 2025 keine GRÜNE Direktkandidatur.");
    notes.push("Verglichen werden die " + (ui.first ? "Erststimmen." : "Zweitstimmen."));
    $("note").textContent = notes.join(" ");
    return;
  }
  if (!a.votes["2016"]) notes.push("2011 und 2016 fehlen Teilergebnisse der geteilten Stadt.");
  if (!a.votes["2021"]) notes.push("Für 2021 ist die örtliche Zuordnung der Briefwahl unsicher.");
  if (!a.votes["2026"]) notes.push("2026: Keine separate Briefwahl, daher kein Gemeindeergebnis.");
  if (ui.party === 2) notes.push("Die AfD trat 2011 nicht an.");
  if ((ui.year < "2021" || ui.compare < "2021") && !ui.ags) notes.push("2011 und 2016 sind Summen der zugeordneten Gemeinden.");
  notes.push("Bis 2021 eine Stimme, 2026 " + (ui.first ? "Erststimmen." : "Zweitstimmen."));
  $("note").textContent = notes.join(" ");
}

function colorRamp(values, count=Object.keys(areas).length) {
  const lo = values.length ? Math.min(...values) : 0, hi = values.length ? Math.max(...values) : 0;
  const bound = Math.max(Math.abs(lo), Math.abs(hi), .1);
  function paint(n) {
    if (n == null) return "url(#na)";
    const t = isDelta() ? Math.abs(n)/bound : .08 + .92*(n-lo)/(hi-lo || 1);
    const color = isDelta() ? (n < 0 ? "#b94922" : "#006856") : part()[1] === "FDP" ? "#e5aa00" : part()[2];
    return "color-mix(in srgb," + color + " " + (t*100).toFixed(2) + "%,white)";
  }
  const low = isDelta() ? -bound : lo, high = isDelta() ? bound : hi;
  const format = isDelta() ? x => delta(x)+" PP" : pct;
  const scale = document.createElement("span");
  scale.className = "scale";
  scale.style.background = "linear-gradient(to right,"+paint(low)+","+paint((low+high)/2)+","+paint(high)+")";
  $("legend").replaceChildren();
  if (values.length) $("legend").append(format(low),scale,format(high));
  if (values.length < count) {
    const key = document.createElement("span");
    key.className = "hatch";
    $("legend").append(key,values.length ? "ohne Wert" : "Keine vergleichbaren Werte");
  }
  return paint;
}

function listen(el, area, title, action) {
  el.addEventListener("click", e => { if (!dragged) action(); });
  el.addEventListener("pointermove", e => showTip(e,area,title));
  el.onpointerleave = () => $("tip").hidden = true;
}

function showTip(e,area,title) {
    if (dragged || e.pointerType !== "mouse") return;
    const rect = $("canvas").getBoundingClientRect(), tip = $("tip");
    const change = difference(area);
    const basis = area.urn ? "\n" + deBasis(area) : "";
    const comparison = area.urn && deUrn(area,true) ? " · nur Urne" : "";
    tip.textContent = title + basis + "\n" + part()[1] + " " + ui.year + " · " + pct(share(area,currentYear(),ui.party,isDelta())) +
      (change == null ? "" : "\n" + delta(change) + " PP zu " + ui.compare + comparison);
    tip.hidden = false;
    tip.style.left = Math.max(4,Math.min(e.clientX-rect.left+12,rect.width-tip.offsetWidth-5))+"px";
    tip.style.top = Math.max(4,e.clientY-rect.top-tip.offsetHeight-10)+"px";
}

function drawMap(refit) {
  if (germany) return deMap(refit);
  const values = Object.values(areas).map(mapValue).filter(n => n != null);
  const paint = colorRamp(values);
  $("maptitle").textContent = part()[1] + (isDelta() ? " · " + ui.year + " gegenüber " + ui.compare : " · " + ui.year);
  $("subtitle").textContent = Object.keys(areas).length + " Wahlkreise · " + (federal || ui.year === "2026" ? (ui.first ? "Erststimmen" : "Zweitstimmen") : "Stimmen") +
    (isDelta() ? " in Prozentpunkten" : " in Prozent");
  for (const [id,a] of Object.entries(areas)) {
    const path = $("wk"+id);
    path.setAttribute("fill",paint(mapValue(a)));
    path.classList.toggle("selected",id === ui.wk || !!towns[ui.ags]?.wk.includes(+id));
    if (path.classList.contains("selected")) $("regions").append(path);
  }
  if (refit) {
    cx=310; cy=355; zoom=1;
    if (ui.wk) {
      const box=$("wk"+ui.wk).getBBox();
      cx=box.x+box.width/2; cy=box.y+box.height/2;
      zoom=Math.min(9,440/box.width,480/box.height);
    } else if (ui.ags) {
      [cx,cy]=towns[ui.ags].point;
      zoom=5;
    }
  }
  view();
}

const maxZoom = germany ? 150 : 16;
function view(preview = false) {
  zoom = Math.max(1,Math.min(maxZoom,zoom));
  const w=620/zoom,h=710/zoom;
  cx=Math.max(w/2,Math.min(620-w/2,cx));
  cy=Math.max(h/2,Math.min(710-h/2,cy));
  $("map").setAttribute("viewBox",[cx-w/2,cy-h/2,w,h].join(" "));
  $("map").classList.toggle("zoomed",zoom>1);
  $("minus").disabled = zoom<=1;
  $("plus").disabled = zoom>=maxZoom;
  if (preview) return;
  drawLocation();
  if (germany) return deView();
  $("labels").replaceChildren();
  $("places").replaceChildren();
  const cities = ["08111000","08212000","08221000","08311000","08421000","08121000","08335043","08416041","08231000"];
  for (const [id,town] of Object.entries(towns)) {
    const [x,y]=town.point;
    const active = ui.ags === id;
    const near = ui.wk && town.wk.includes(+ui.wk) && zoom>1.3;
    if (!active && !near && (!cities.includes(id) || zoom>2)) continue;
    const group = svg("g",{transform:"translate("+x+" "+y+") scale("+1/zoom+")"},active || near ? $("places") : $("labels"));
    const r = active ? 9 : near ? 5 : 3.5;
    const dot = svg("circle",{r:phone.matches && (active || near) ? r*1.6 : r, class:active ? "pin" : "",fill:"#162f38"},group);
    if (active || near) listen(dot,town,town.name,()=>selectPlace(ui.wk,id));
    if (active || (!near && !ui.ags)) {
      const left = x > cx + w*.23;
      const gap = active && phone.matches ? 19 : 12;
      svg("text",{x:left ? -gap : gap,y:5,"text-anchor":left ? "end" : "start"},group).textContent=town.name;
    }
  }
}

let drag, dragged = false, pinch;
const pointers = new Map();
$("map").onpointerdown = e => {
  if (e.pointerType === "mouse") {
    pointers.clear();
    pinch=null;
    drag=null;
  }
  if (pointers.size >= 2) return;
  pointers.set(e.pointerId,e);
  if (pointers.size === 2) {
    const [a,b] = pointers.values();
    const mid = new DOMPoint((a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2);
    const matrix = $("map").getScreenCTM();
    pinch = {zoom,scale:matrix.a,anchor:mid.matrixTransform(matrix.inverse()),
      distance:Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))};
    drag=null;
    dragged=true;
    $("tip").hidden=true;
    for (const id of pointers.keys()) $("map").setPointerCapture(id);
    return;
  }
  dragged=false;
  // On the inline phone map a single swipe scrolls the page, even after zooming.
  if (zoom>1 && (e.pointerType!=="touch" || !phone.matches || mapDialog.open)) {
    drag={x:e.clientX,y:e.clientY,cx,cy};
  }
};
$("map").onpointermove = e => {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId,e);
  if (pinch) {
    const [a,b] = pointers.values();
    const rect=$("map").getBoundingClientRect();
    const ratio=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)/pinch.distance;
    zoom=Math.min(maxZoom,Math.max(1,pinch.zoom*ratio));
    const scale=pinch.scale*zoom/pinch.zoom;
    cx=pinch.anchor.x-((a.clientX+b.clientX-rect.width)/2-rect.left)/scale;
    cy=pinch.anchor.y-((a.clientY+b.clientY-rect.height)/2-rect.top)/scale;
    // Scale the SVG during the gesture; resize thousands of markers only on release.
    view(true);
    return;
  }
  if (!drag || !e.buttons) return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if (Math.hypot(dx,dy)<5) return;
  dragged=true;
  $("tip").hidden=true;
  $("map").setPointerCapture(e.pointerId);
  const scale=$("map").getScreenCTM().a;
  cx=drag.cx-dx/scale; cy=drag.cy-dy/scale;
  view();
};
$("map").onpointerup = $("map").onpointercancel = e => {
  if (!pointers.delete(e.pointerId)) return;
  drag=null;
  if (pinch) {
    pinch=null;
    view();
  }
};
$("plus").onclick = () => {zoom*=1.6; view();};
$("minus").onclick = () => {zoom/=1.6; view();};
$("fit").onclick = () => {zoom=1;view();};
$("info").onclick = $("source").onclick = () => $("method").showModal();
$("party").onchange = e => {ui.party=+e.target.value; render();};
if (!germany) $("compare").onchange = e => {ui.compare=e.target.value; render();};
$("wk").onchange = e => selectPlace(e.target.value);
if (!germany) $("town").onchange = e => selectPlace(ui.wk,e.target.value);
$("back").onclick = () => selectPlace(ui.ags ? ui.wk : "");
$("reset").onclick = () => {
  Object.assign(ui,{year:years.at(-1),first:false,compare:"2021",party:0,wk:"",ags:"",mode:"anteil"});
  render(true);
};
for (const b of $("mode").children) b.onclick=()=>{ui.mode=b.dataset.mode;render();};
for (const b of $("vote").children) b.onclick=()=>{ui.first=b.dataset.type==="erst";render();};
function configure(bt) {
  if (bt === federal) return;
  federal = bt;
  ({areas, towns, state} = window.DE || (bt ? window.ATLAS.btw : window.ATLAS));
  years = bt ? ["2021","2025"] : ["2011","2016","2021","2026"];
  if (!germany) {
    selected($("ltw"), !bt);
    selected($("btw"), bt);
  }
  $("boundaries").textContent = "Gebietsstand " + years.at(-1);
  for (const id of ["years","trend","regions"]) $(id).replaceChildren();
  $("tip").hidden = true;
  for (const [id,a] of Object.entries(areas)) {
    const path=svg("path",{id:"wk"+id,d:a.path,"fill-rule":"evenodd","aria-label":wkTitle(id)},$("regions"));
    listen(path,a,wkTitle(id),()=>selectPlace(id));
  }
  options("wk",[["","Alle "+Object.keys(areas).length+" Wahlkreise"],...Object.keys(areas).map(id=>[id,wkTitle(id)])],"");
  for (const y of years) {
  const b=document.createElement("button");
  b.textContent=y;
  b.onclick=()=>showYear(y);
  $("years").append(b);
  const t=document.createElement("button");
  t.innerHTML="<b></b><i></i><span>"+y+"</span>";
  t.onclick=()=>showYear(y);
  $("trend").append(t);
  }
}
parties.forEach((p,i)=>{
  const b=document.createElement("button");
  b.innerHTML="<span>"+p[1]+"</span><span class='track'><i></i></span><b></b><span></span>";
  b.id="bar"+i;
  b.querySelector("i").style.background=p[1]==="FDP"?"#f1bd16":p[2];
  b.onclick=()=>{ui.party=i;render();b.focus({preventScroll:true});};
  $("bars").append(b);
});
if (germany) deSetup();
else {
  $("ltw").onclick=()=>chooseElection(false);
  $("btw").onclick=()=>chooseElection(true);
}
options("party", parties.map((p,i)=>[i,p[1]]),0);
setupApp();
window.addEventListener("hashchange",restore);
restore();
