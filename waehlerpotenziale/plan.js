"use strict";

const $ = id => document.getElementById(id);
const teams = ["Nicht zugeteilt", "Team 1", "Team 2", "Team 3", "Team 4", "Team 5", "Team 6"];
const key = d => "waehlerpotenziale:btw25:" + d.ags + ":" + d.code;
const fmt = new Intl.NumberFormat("de-DE", {maximumFractionDigits:1});
const canvas = $("chart"), ctx = canvas.getContext("2d");
let districts, district, streets = [], distance, loaded = false, request = 0;
let legs = [], origin;
const lengthText = m => m < 1000 ? m+" m" : fmt.format(m/1000)+" km";
let selected, routeMode = true, openOnly = false;
let layers = {}, center = [0,0], zoom = 1, scale = 1, width, height, pins = [];
const session = new Map();

function text(tag, value) {
  const element = document.createElement(tag);
  element.textContent = value;
  return element;
}

function read(d) {
  const id = key(d);
  if (session.has(id)) return session.get(id);
  try {
    const value = JSON.parse(localStorage.getItem(id));
    if (value && Object.hasOwn(teams,value.team) && Array.isArray(value.done)) return value;
  } catch { warnStorage(); }
  return {team:0, done:[]};
}

function warnStorage() {
  $("saved").textContent = "Nicht gespeichert · Nur bis zum Neuladen";
}

function save(plan) {
  const id = key(district);
  try {
    localStorage.setItem(id, JSON.stringify(plan));
    session.delete(id);
    $("saved").textContent = "Lokal gespeichert · Dieser Browser";
  } catch {
    session.set(id, plan);
    warnStorage();
  }
}

function cityDistricts() {
  return districts.filter(d => d.ags === $("city").value);
}

function changeCity(id) {
  $("district").replaceChildren(...cityDistricts().map(d => new Option(d.code+" · "+d.name,d.id)));
  if (typeof id==="number") $("district").value=id;
  changeDistrict();
}

async function json(url) {
  if (!Object.hasOwn(demoData,url)) throw Error("Keine Testdaten für diese Auswahl");
  return structuredClone(demoData[url]);
}

function problem(err) {
  $("error").hidden = false;
  $("error").textContent = err.message + ". Bitte lokalen Server prüfen und neu laden.";
}

async function changeDistrict() {
  const id = ++request;
  district = districts.find(d => d.id === Number($("district").value));
  $("error").hidden = true;
  $("title").textContent = district.city + " · " + district.code;
  $("place").textContent = district.name;
  $("address").textContent = "Start und Ziel · " + district.address;
  $("team").value = read(district).team;
  $("districtLabel").textContent = "Wahlbezirk " + district.code;
  $("tip").hidden = true;
  $("details").textContent = "Straßen werden geladen …";
  loaded = false;
  streets = [];
  pins = [];
  selected = null;
  $("list").replaceChildren();
  $("missing").textContent = "";
  $("return").textContent = "";
  $("badge").hidden = $("bar").parentElement.hidden = true;
  $("csv").disabled = $("print").disabled = true;
  ctx.clearRect(0,0,width,height);
  try {
    const data = await json("/tour/" + district.id);
    if (id !== request) return;
    streets = data.streets;
    distance = data.distance;
    origin = data.origin || district.start;
    legs = data.legs.map(l=>({...l,geometry:path([l.points])}));
    streets.forEach((s,i) => {
      s.number = i < legs.length-1 ? i+1 : null;
      if (s.number) s.point = legs[i].points.at(-1);
    });
    layers = Object.fromEntries(Object.entries(data.base).map(([k,lines])=>[k,path(lines)]));
    if (!layers.road) {
      $("error").hidden = false;
      $("error").textContent = "Lokale Hintergrundkarte fehlt. Die Tour bleibt verfügbar.";
    }
    for (const s of streets) s.geometry = path(s.lines);
    loaded = true;
    openOnly = false;
    $("list").scrollTop = 0;
    $("csv").disabled = $("print").disabled = false;
    $("badge").hidden = $("bar").parentElement.hidden = false;
    refresh();
    fit();
  } catch (e) { if (id === request) problem(e); }
}

function refresh() {
  if (!loaded) return;
  const plan = read(district);
  $("team").value = plan.team;
  const complete = streets.filter(s => plan.done.includes(s.id)).length;
  const count = streets.length;
  const mapped = streets.filter(s => s.number).length;
  $("districtLabel").textContent = "WK " + district.wk + " · " + district.code + " · " + teams[plan.team];
  $("details").textContent = distance == null ? "Kein zusammenhängender Fußweg verfügbar" :
    mapped + " Stopps · " + lengthText(distance) + " Fußweg inkl. Rückweg · ca. " +
    Math.round(distance/75) + " Min. reine Gehzeit";
  $("return").textContent = legs.length ? "Rückweg zum Start · " + lengthText(legs.at(-1).meters) : "";
  $("badge").dataset.stage = complete === count ? 2 : complete ? 1 : 0;
  $("badge").textContent = ["Offen","In Arbeit","Erledigt"][$("badge").dataset.stage];
  $("bar").max = count;
  $("bar").value = complete;
  $("progress").textContent = complete + " von " + count + " Straßen erledigt";
  $("percent").textContent = Math.round(100 * complete/count) + " %";
  $("only").setAttribute("aria-pressed",openOnly);
  const unknown = streets.filter(s=>!s.point).length;
  const unlinked = count - mapped - unknown;
  $("missing").textContent = [unknown && unknown+" ohne Kartenpunkt",unlinked && unlinked+" ohne Weganschluss",
                              count>mapped && "separat prüfen"].filter(Boolean).join(" · ");
  const scroll = $("list").scrollTop;
  const items = [];
  for (const s of streets) {
    const done = plan.done.includes(s.id);
    if (openOnly && done) continue;
    const row = document.createElement("div");
    row.className = "stop";
    row.id = "stop" + s.id;
    row.dataset.done = done;
    row.dataset.selected = selected === s;
    const button = document.createElement("button");
    button.append(text("b",s.number || "–"),text("span",s.name));
    button.disabled = !s.number;
    button.title = s.number ? "Fußweg zu diesem Stopp zeigen" : s.point ? "Ohne Weganschluss" : "Ohne Kartenpunkt";
    button.append(text("small",s.number ? lengthText(legs[s.number-1].meters) : button.title));
    button.onclick = () => highlight(s,true);
    const check = document.createElement("input");
    check.type = "checkbox";
    check.checked = done;
    check.setAttribute("aria-label",s.name+" erledigt");
    check.onchange = () => {
      const current = read(district);
      current.done = current.done.filter(id=>id!==s.id);
      if (check.checked) current.done.push(s.id);
      save(current);
      refresh();
      const next = $("stop"+s.id) || $("list").children[Math.min(items.indexOf(row), $("list").children.length-1)];
      (next?.querySelector("input") || $("only")).focus({preventScroll:true});
    };
    const target = document.createElement("label");
    target.className = "checkTarget";
    target.append(check);
    row.append(button,target);
    items.push(row);
  }
  $("list").replaceChildren(...(items.length ? items : [text("p","Alle Straßen dieser Tour sind erledigt.")]));
  $("list").scrollTop = scroll;
  draw();
}

function overview() {
  const rows = cityDistricts().map(d => [d,read(d)]).filter(([,p]) =>
    $("teamFilter").value === "*" || p.team === +$("teamFilter").value);
  $("townTitle").textContent = $("city").selectedOptions[0].text;
  $("totals").textContent = rows.filter(([d,p])=>p.done.length === d.count).length +
    " von " + rows.length + " Touren erledigt · " + rows.filter(([,p])=>!p.team).length + " nicht zugeteilt";
  $("rows").replaceChildren();
  for (const [d,p] of rows) {
    const button = text("button",d.code + " · " + d.name);
    button.append(text("span",(teams[p.team])+" · "+p.done.length+"/"+d.count));
    button.onclick = () => {
      $("overview").close();
      $("district").value = d.id;
      changeDistrict();
    };
    $("rows").append(button);
  }
  if (!rows.length) $("rows").append(text("p","Keine Touren für dieses Team."));
}

function exportCSV() {
  const p = read(district);
  const rows = [["Gemeinde","Bezirk","Team","Start und Ziel","Stopp","Straße","Bereiche","Status","Fußweg zum Stopp (m)"]];
  for (const s of streets) rows.push([district.city,district.code,teams[p.team],district.address,
    s.number || (s.point ? "Ohne Weganschluss" : "Ohne Kartenpunkt"),s.name,s.ranges,
    p.done.includes(s.id) ? "Erledigt" : "Offen",s.number ? legs[s.number-1].meters : ""]);
  if (legs.length) rows.splice(legs.length,0,[district.city,district.code,teams[p.team],district.address,
    "Rückweg","","","",legs.at(-1).meters]);
  const quote = value => '"' + String(value).replace(/^([=+@-])/,"'$1").replaceAll('"','""') + '"';
  const csv = rows.map(r => r.map(quote).join(";")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}));
  a.download = (document.body.classList.contains("demo")?"DEMO-":"")+"Tour-"+district.ags+"-"+district.code+".csv";
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}

// Metric coordinates relative to the polling station. North points up.
function meters([lon,lat]) {
  const [x,y] = district.start;
  return [(lon-x)*111320*Math.cos(y*Math.PI/180),(y-lat)*111320];
}

function path(lines) {
  const p = new Path2D();
  for (const line of lines) {
    p.moveTo(...meters(line[0]));
    for (let i=1;i<line.length;i++) p.lineTo(...meters(line[i]));
  }
  return p;
}

function screen(point) {
  const [x,y] = meters(point);
  return [width/2+(x-center[0])*scale,height/2+(y-center[1])*scale];
}

function fit(points) {
  if (!loaded || !width || !height) return;
  const pts = (Array.isArray(points) ? points : [origin,...legs.flatMap(l=>l.points)]).map(meters);
  const xs = pts.map(p=>p[0]), ys = pts.map(p=>p[1]);
  const left = Math.min(...xs), top = Math.min(...ys);
  const w = Math.max(...xs)-left, h = Math.max(...ys)-top;
  center = [left+w/2,top+h/2];
  const target = Math.min((width-108)/Math.max(w,180),(height-108)/Math.max(h,180));
  if (Array.isArray(points)) {
    magnify(target/scale);
    return;
  }
  zoom = 1;
  scale = target;
  draw();
}

function resize() {
  const ratio = devicePixelRatio || 1;
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  canvas.width = width*ratio;
  canvas.height = height*ratio;
  ctx.setTransform(ratio,0,0,ratio,0,0);
  fit();
}

function magnify(multiplier) {
  if (!loaded) return;
  const target = Math.min(8,Math.max(1,zoom*multiplier));
  scale *= target/zoom;
  zoom = target;
  draw();
}

function highlight(s,focus) {
  selected = s;
  if (openOnly && read(district).done.includes(s.id)) openOnly = false;
  if (focus) {
    mode(true);
    fit(legs[s.number-1].points);
  }
  refresh();
  const row = $("stop"+s.id);
  if (row) $("list").scrollTop += row.getBoundingClientRect().top -
    $("list").getBoundingClientRect().top - 55;
}

// Offset crowded labels, not the underlying route or distance calculation.
function layoutPins(stops) {
  const placed = [{s:null,xy:screen(origin)}];
  const gap = routeMode ? 27 : 15;
  for (const s of stops) {
    const [x,y] = screen(s.point);
    let a=x, b=y;
    for (let i=1;i<=100;i++) {
      if (placed.every(p=>Math.hypot(p.xy[0]-a,p.xy[1]-b) >= (p.s ? gap : 30))) break;
      const radius = 30*Math.ceil(i/10);
      a = x+Math.cos(i*Math.PI/5)*radius;
      b = y+Math.sin(i*Math.PI/5)*radius;
    }
    if (a!==x || b!==y) {
      ctx.strokeStyle = "#355768";
      ctx.lineWidth = 1.4;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.stroke();
      ctx.fillStyle = "#355768";
      ctx.beginPath();ctx.arc(x,y,3,0,Math.PI*2);ctx.fill();
    }
    placed.push({s,xy:[a,b]});
  }
  return placed.reverse();
}

function draw() {
  if (!loaded) return;
  $("minus").disabled = zoom<=1;
  $("plus").disabled = zoom>=8;
  ctx.fillStyle = "#f4f3ef";
  ctx.fillRect(0,0,width,height);
  ctx.save();
  ctx.translate(width/2,height/2);
  ctx.scale(scale,scale);
  ctx.translate(-center[0],-center[1]);
  ctx.lineJoin = ctx.lineCap = "round";
  function stroke(p,color,size) {
    if (!p) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = size/scale;
    ctx.stroke(p);
  }
  for (const [k,color] of [["green","#dcead9"],["water","#b8dce9"],["block","#e4e0d9"]]) {
    ctx.fillStyle = color;
    if (layers[k]) ctx.fill(layers[k]);
  }
  stroke(layers.river,"#aacfe0",3);
  const weight = Math.max(.65,Math.min(2,scale));
  stroke(layers.path,"#fff",2*weight);
  for (const [k,w] of [["main",10],["road",6]]) {
    stroke(layers[k],"#d8d7ce",w*weight+1.6);
    stroke(layers[k],"white",w*weight);
  }
  const done = read(district).done;
  const stops = streets.filter(s=>s.number);
  for (const s of stops) {
    const complete = done.includes(s.id);
    stroke(s.geometry,complete ? "#6cb29e" : "#91b5bd",routeMode ? 2.5 : 5);
  }
  if (routeMode) {
    for (const leg of legs) stroke(leg.geometry,"#ffffffed",7);
    for (const leg of legs) stroke(leg.geometry,"#00725c",4);
    if (selected) stroke(legs[selected.number-1].geometry,"#e98a25",5);
  } else if (selected) {
    stroke(selected.geometry,"#e98a25",6);
  }
  ctx.restore();
  pins = layoutPins(stops);
  const occupied = pins.map(({xy:[x,y]})=>[x-14,y-14,x+14,y+14]);
  for (const {s,xy:[x,y]} of pins) {
    const complete = s && done.includes(s.id);
    const active = s && s===selected;
    const radius = !s || active ? 15 : routeMode ? 12 : 6;
    if (active) {
      ctx.fillStyle = "#ffb54a70";
      ctx.beginPath();ctx.arc(x,y,21,0,2*Math.PI);ctx.fill();
    }
    ctx.lineWidth = 2;
    ctx.strokeStyle = !s ? "#795715" : active ? "#b95808" : "#006956";
    ctx.fillStyle = !s ? "#ffcf57" : complete ? "#006956" : "#fff";
    ctx.beginPath();ctx.arc(x,y,radius,0,2*Math.PI);ctx.fill();ctx.stroke();
    if (routeMode || !s || active) {
      ctx.fillStyle = complete ? "white" : "#123d3b";
      ctx.font = "bold 12px system-ui";
      ctx.textAlign = "center";ctx.textBaseline = "middle";
      ctx.fillText(s ? s.number : "S",x,y);
    }
  }
  ctx.textAlign = "left";
  ctx.font = "600 12px system-ui";
  for (const {s,xy:[x,y]} of [...pins].reverse().sort((a,b)=>Number(b.s===selected)-Number(a.s===selected))) {
    const name = s?.name || "Start";
    const w = ctx.measureText(name).width;
    for (const [a,b] of [[x+18,y],[x-w-18,y],[x-w/2,y-24],[x-w/2,y+24]]) {
      if (a<5 || a+w>width-5 || b<11 || b>height-14 || (a<56 && b<155)) continue;
      if (occupied.some(([l,t,r,d])=>a+w+3>l && a-3<r && b+10>t && b-10<d)) continue;
      ctx.strokeStyle = "#ffffffee";ctx.lineWidth = 4;
      ctx.strokeText(name,a,b);
      ctx.fillStyle = "#2c4951";
      ctx.fillText(name,a,b);
      occupied.push([a,b-9,a+w,b+9]);
      break;
    }
  }
}

let drag;
function pinAt(e) {
  return pins.map(p=>({...p,dist:Math.hypot(e.offsetX-p.xy[0],e.offsetY-p.xy[1])}))
    .sort((a,b)=>a.dist-b.dist).find(p=>p.dist<=16);
}
pinchMap(canvas,()=>{drag=null;},(factor,from,to)=>{
  if (!loaded || !scale) return;
  const target=Math.min(8,Math.max(1,zoom*factor));
  const next=scale*target/zoom;
  center=[center[0]+from.x/scale-to.x/next,center[1]+from.y/scale-to.y/next];
  scale=next;
  zoom=target;
  draw();
});
canvas.onpointerdown = e => {
  if (!loaded) return;
  canvas.setPointerCapture(e.pointerId);
  drag = {x:e.clientX,y:e.clientY,origin:center};
  $("tip").hidden = true;
};
canvas.onpointermove = e => {
  if (drag) {
    const dx = e.clientX-drag.x, dy = e.clientY-drag.y;
    if (Math.hypot(dx,dy)>4) drag.moved = true;
    if (!drag.moved) return;
    center = [drag.origin[0]-dx/scale,drag.origin[1]-dy/scale];
    draw();
    return;
  }
  const pin = pinAt(e), tip = $("tip");
  canvas.style.cursor = pin ? "pointer" : "grab";
  tip.hidden = !pin;
  if (pin) {
    tip.textContent = pin.s?.name || district.address;
    tip.style.left = Math.max(4,Math.min(width-tip.offsetWidth-5,e.offsetX+12))+"px";
    tip.style.top = Math.max(3,e.offsetY-tip.offsetHeight-12)+"px";
  }
};
canvas.onpointerup = e => {
  if (drag && !drag.moved) {
    const pin = pinAt(e);
    if (pin?.s) highlight(pin.s,false);
    else {selected = null;refresh();}
  }
  drag = null;
};
canvas.onpointerleave = () => $("tip").hidden = true;
canvas.onpointercancel = () => {drag=null;};

function mode(on) {
  routeMode = on;
  $("tour").setAttribute("aria-pressed",on);
  $("roads").setAttribute("aria-pressed",!on);
  $("routeKey").hidden = !on;
  draw();
}
$("plus").onclick = ()=>magnify(1.5);
$("minus").onclick = ()=>magnify(1/1.5);
$("fit").onclick = fit;
$("roads").onclick = ()=>mode(false);
$("tour").onclick = ()=>mode(true);
$("team").onchange = () => {save({...read(district),team:+$("team").value});refresh();};
$("only").onclick = () => {openOnly=!openOnly;refresh();};
$("all").onclick = () => {
  $("teamFilter").value = "*";
  overview();
  $("overview").showModal();
};
$("teamFilter").onchange = overview;
$("city").onchange = changeCity;
$("district").onchange = changeDistrict;
$("info").onclick = ()=>$("help").showModal();
$("csv").onclick = exportCSV;
$("print").onclick = ()=>window.print();
let restoreFilter;
window.onbeforeprint = () => {restoreFilter=openOnly;openOnly=false;refresh();};
window.onafterprint = () => {openOnly=restoreFilter;refresh();};
window.onstorage = () => {refresh();if ($("overview").open) overview();if (!$("wkView").hidden) renderWK();};
new ResizeObserver(resize).observe(canvas);
async function init() {
  districts = await json("/districts");
  for (const [ags,name] of new Map(districts.map(d=>[d.ags,d.city]))) {
    $("city").add(new Option(name,ags));
  }
  if (districts.some(d => d.ags === "08116077")) $("city").value = "08116077";
  $("teamFilter").add(new Option("Alle Teams","*"));
  teams.forEach((name,i)=>{
    $("team").add(new Option(name,i));
    $("teamFilter").add(new Option(name,i));
  });
  changeCity();
  await initWK();
}
init().catch(problem);
