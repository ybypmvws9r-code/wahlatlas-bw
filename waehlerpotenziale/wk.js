"use strict";

let wks, wkData, wkTours, wkPoints, wkFocus, wkDrag;
const wkStages = ["missing","pending","active","complete"];
function stage(d) {
  const count = read(d).done.length;
  return count >= d.count ? 3 : count ? 2 : 1;
}

function wkSelect(wk) {
  history.replaceState(null,"","#wk="+wk);
  $("wk").value = wk;
  wkData = wks[wk];
  wkTours = districts.filter(d=>d.wk===+wk);
  $("wkTitle").textContent = "WK " + wk + " · " + wkData.name;
  $("wkTown").replaceChildren(new Option("Alle Gemeinden",""),
    ...wkData.towns.map(t=>new Option(t.name,t.ags)));
  $("status").value = "";
  $("wkRows").scrollTop = 0;
  renderWK(true);
}

function showWK(active) {
  charts.hide();
  reports.hide();
  $("planView").hidden = active;
  $("wkView").hidden = !active;
  $("wkTab").setAttribute("aria-pressed",active);
  $("planTab").setAttribute("aria-pressed",!active);
  $("error").hidden = true;
  if (!active) {
    history.replaceState(null,"",location.pathname);
    resize();
  }
}

function goTour(d) {
  $("city").value = d.ags;
  showWK(false);
  changeCity(d.id);
  window.scrollTo(0,0);
}

function selectTown(ags) {
  $("wkTown").value = ags;
  $("wkRows").scrollTop = 0;
  renderWK(true);
}

function renderWK(refit=false) {
  const town = $("wkTown").value, filter = $("status").value;
  const total = wkData.towns.reduce((n,t)=>n+t.count,0);
  const completed = wkTours.filter(d=>stage(d)===3).length;
  const assigned = wkTours.filter(d=>read(d).team).length;
  $("wkDetails").textContent = (wkData.towns.length===1 ? "1 Gemeinde" : wkData.towns.length+" Gemeinden")+
    " · "+total+" Urnenwahlbezirke · "+
    wkTours.length+" mit Tourdaten";
  $("wkProgress").textContent = wkTours.length ? completed+" von "+wkTours.length+" Touren erledigt" : "Noch keine Tourdaten";
  $("wkPercent").textContent = wkTours.length ? Math.round(100*completed/wkTours.length)+" %" : "–";
  $("wkBar").max = wkTours.length || 1;
  $("wkBar").value = completed;
  $("wkStats").textContent = assigned+" zugeteilt · "+(total-wkTours.length)+" Bezirke ohne Tourdaten";
  $("wkHeading").textContent = town ? $("wkTown").selectedOptions[0].text : "Gemeinden";
  $("wkBack").hidden = !town;
  const list = $("wkRows");
  list.replaceChildren();
  wkPoints = [];
  const towns = wkData.towns.filter(t=>!town || t.ags===town)
    .map(t=>({...t,tours:wkTours.filter(d=>d.ags===t.ags)}))
    .sort((a,b)=>Number(!!b.tours.length)-Number(!!a.tours.length));
  for (const t of towns) {
    const tours = t.tours.filter(d=>!filter || filter==="planned" ||
      (filter==="pending" && stage(d)!==3) || (filter==="done" && stage(d)===3));
    const missing = !t.tours.length && (!filter || filter==="missing");
    if (!tours.length && !missing) continue;
    if (missing) wkPoints.push({point:t.point, town:t});
    for (const d of tours) wkPoints.push({point:d.start, town:t, d});
    if (town && tours.length) {
      for (const d of tours) {
        const p = read(d);
        const row = text("button",d.code+" · "+d.name);
        row.append(text("span",teams[p.team]+" · "+p.done.length+"/"+d.count+" ›"));
        row.className = wkStages[stage(d)];
        row.onclick = ()=>goTour(d);
        list.append(row);
      }
    } else {
      const row = text("button",t.name);
      row.append(text("span",missing ? t.count+(t.count===1 ? " Bezirk" : " Bezirke")+" · keine Tour" :
        tours.filter(d=>stage(d)===3).length+"/"+tours.length+" erledigt ›"));
      row.className = missing ? "missing" : "planned";
      row.onclick = ()=>selectTown(t.ags);
      list.append(row);
      if (town) list.append(text("p","Für diese Gemeinde fehlen Straßenbereiche. Es ist keine Tour hinterlegt."));
    }
  }
  if (!list.children.length) list.append(text("p","Keine Treffer für diese Auswahl."));
  if (refit) {
    const points = town && wkPoints.length ? wkPoints.map(p=>p.point) : wkData.rings.flat();
    const xs=points.map(p=>p[0]), ys=points.map(p=>p[1]);
    const l=Math.min(...xs), r=Math.max(...xs), b=Math.min(...ys), t=Math.max(...ys);
    wkFocus = {x:(r+l)/2,y:(t+b)/2,scale:Math.min(660/Math.max(.025,(r-l)*.66),460/Math.max(.025,t-b))};
  }
  drawWK();
}

function wkSvg(tag,attrs) {
  const el=document.createElementNS("http://www.w3.org/2000/svg",tag);
  for (const [k,v] of Object.entries(attrs)) el.setAttribute(k,v);
  $("wkMap").append(el);
  return el;
}

function drawWK() {
  const map=$("wkMap"), tip=$("wkTip");
  map.replaceChildren();
  tip.hidden=true;
  const {x,y,scale}=wkFocus;
  const project=([lon,lat])=>[400+(lon-x)*.66*scale,280+(y-lat)*scale];
  const outline=wkData.rings.map(ring=>"M"+ring.map(project).join(" ")+"Z").join("");
  wkSvg("path",{d:outline,fill:"#deefeb",stroke:"#478d83","stroke-width":2,"fill-rule":"evenodd"});
  const groups=[];
  for (const p of wkPoints) {
    const [a,b]=project(p.point);
    const group=groups.find(g=>g.town.ags===p.town.ags && Math.hypot(a-g.a,b-g.b)<27);
    if (group && p.d) group.items.push(p.d);
    else groups.push({a,b,town:p.town,items:p.d?[p.d]:[]});
  }
  const occupied=groups.map(g=>[g.a-14,g.b-14,g.a+14,g.b+14]);
  const named = new Set();
  for (const {a,b,town,items} of groups.reverse()) {
    if (a < -20 || a>820 || b < -20 || b>580) continue;
    const many=items.length>1, d=items[0];
    const state=!d ? 0 : items.every(t=>stage(t)===3) ? 3 : items.some(t=>stage(t)>1) ? 2 : 1;
    const radius=many?14:d?9:7;
    const circle = wkSvg("circle",{cx:a,cy:b,r:radius,class:wkStages[state]});
    const label=town.name+(many ? " · "+items.length+" Touren" : d ? " · "+d.code+" · "+d.name : " · keine Tourdaten");
    circle.onpointermove=e=>{
      if (wkDrag) return;
      const rect=map.getBoundingClientRect();
      tip.textContent=label;
      tip.hidden=false;
      tip.style.left=Math.max(2,Math.min(rect.width-tip.offsetWidth-5,e.clientX-rect.left+10))+"px";
      tip.style.top=Math.max(3,e.clientY-rect.top-tip.offsetHeight-10)+"px";
    };
    circle.onpointerleave=()=>tip.hidden=true;
    circle.onclick=()=>{
      if (!many && d) return goTour(d);
      if (!many || !$("wkTown").value) return selectTown(town.ags);
      const ids=new Set(items.map(t=>t.code));
      for (const row of $("wkRows").children) row.hidden=!ids.has(row.textContent.split(" · ")[0]);
      $("wkHeading").textContent=town.name+" · "+items.length+" Touren";
      $("wkRows").scrollTop=0;
    };
    if (many) wkSvg("text",{x:a,y:b+5,class:"count"}).textContent=items.length;
    const name=$("wkTown").value && d && !many ? d.code : town.name;
    if (named.has(name)) continue;
    const w=name.length*7.9;
    for (const [left,cy] of [[a+radius+4,b],[a-radius-4-w,b],[a-w/2,b-24],[a-w/2,b+24]]) {
      if (left<5 || left+w>795 || cy<12 || cy>548 || (left<65 && cy<110)) continue;
      if (occupied.some(([l,t,r,h])=>left+w>l && left<r && cy+9>t && cy-9<h)) continue;
      wkSvg("text",{x:left,y:cy+5,class:"label"}).textContent=name;
      occupied.push([left,cy-9,left+w,cy+9]);
      named.add(name);
      break;
    }
  }
}

async function initWK() {
  wks=await json("/wk");
  $("wk").replaceChildren(...Object.entries(wks).map(([id,w])=>new Option(id+" · "+w.name,id)));
  $("wkMap").setAttribute("viewBox","0 0 800 560");
  $("wkTab").onclick=()=>{
    if (!$("wkView").hidden) return;
    const wk=$("planView").hidden && wkData ? $("wk").value : district.wk;
    showWK(true);
    wkSelect(wk);
  };
  $("planTab").onclick=()=>showWK(false);
  $("wk").onchange=e=>wkSelect(e.target.value);
  $("wkTown").onchange=e=>selectTown(e.target.value);
  $("status").onchange=()=>renderWK(true);
  $("wkFit").onclick=$("wkBack").onclick=()=>selectTown("");
  $("wkPlus").onclick=()=>{wkFocus.scale=Math.min(90000,wkFocus.scale*1.6);drawWK();};
  $("wkMinus").onclick=()=>{wkFocus.scale=Math.max(350,wkFocus.scale/1.6);drawWK();};
  const map=$("wkMap");
  pinchRegion(map,()=>wkFocus,"scale",350,90000,()=>{wkDrag=null;},drawWK);
  map.onpointerdown=e=>{
    if (e.target.tagName==="circle") return;
    map.setPointerCapture(e.pointerId);
    wkDrag={x:e.clientX,y:e.clientY,origin:{...wkFocus}};
  };
  map.onpointermove=e=>{
    if (!wkDrag) return;
    const factor=wkFocus.scale*map.getScreenCTM().a;
    wkFocus.x=wkDrag.origin.x-(e.clientX-wkDrag.x)/(.66*factor);
    wkFocus.y=wkDrag.origin.y+(e.clientY-wkDrag.y)/factor;
    drawWK();
  };
  map.onpointerup=map.onpointercancel=()=>{wkDrag=null;};
  function restoreWK() {
    const params=new URLSearchParams(location.hash.slice(1));
    if (params.has("diagramm")) return charts.show(params.get("diagramm"));
    if (params.has("cockpit") || params.has("dashboard")) return reports.show(params.has("dashboard"),params.get("dashboard")??params.get("cockpit"));
    if (!location.hash) return reports.show(false);
    const initial=params.get("wk");
    if (Object.hasOwn(wks,initial)) {showWK(true);wkSelect(initial);}
    else if ($("planView").hidden) showWK(false);
  }
  window.addEventListener("hashchange",restoreWK);
  restoreWK();
}
