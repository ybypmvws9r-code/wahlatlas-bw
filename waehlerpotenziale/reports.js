"use strict";
const $=id=>document.getElementById(id);
function text(tag,value) {
  const node=document.createElement(tag);
  node.textContent=value;
  return node;
}
function button(label,action) {
  const b=text("button",label);
  b.onclick=action;
  return b;
}
const number=v=>v==null?"–":v.toLocaleString("de-DE");
const decimal=v=>v.toLocaleString("de-DE",{minimumFractionDigits:2,maximumFractionDigits:2});
const percent=v=>v==null?"–":decimal(v)+" %";
const change=v=>v==null?"–":(v>0?"+":"")+decimal(v)+" Pp.";
const wkName=id=>"WK "+id.padStart(3,"0")+" · "+DE.areas[id].name;
const matches=(name,id,query)=>name.toLowerCase().includes(query.trim().toLowerCase()) ||
  id.padStart(3,"0").startsWith(query.trim()) || id===query.trim();
let towns=new URLSearchParams(location.hash.slice(1)).get("ebene")==="gemeinden";
let delta=false, tab="cockpit", selected=new Set(), rows=[], focusRow;
let page=0, sort=1, direction=-1;
const size=40;
const party=()=>$("party").selectedOptions[0].text;
const measure=area=>Results.result(area,+$("party").value,$("vote").value);
const districts=()=>Object.keys(DE.areas).filter(id=>!$("land").value || DE.areas[id].land===$("land").value);
const label=r=>towns?r.name:wkName(r.id);
const columns=[
  ["Gebiet",r=>r.name],["2025",r=>r.a.share,percent],["Änderung",r=>r.delta,change],
  ["2021",r=>r.b.share,percent],["Vergleichsbasis",r=>r.basis],
  ["Stimmen 2025",r=>r.a.votes,number],["Gültige 2025",r=>r.a.valid,number],["Basis 2025",r=>r.a.basis],
  ["Stimmen 2021",r=>r.b.votes,number],["Gültige 2021",r=>r.b.valid,number],["Basis 2021",r=>r.b.basis],
  ["Vergleich 2025",r=>r.basis==="–"?null:r.x.share,percent],["Vergleich 2021",r=>r.basis==="–"?null:r.y.share,percent],
  ["Stimmendifferenz",r=>r.difference,number],["Kennung",r=>r.id],
  ["Wahlkreise",r=>towns?r.area.wk.join(", "):r.id]
];
function refresh() {
  const land=$("land").value, ids=districts(), query=$("rSearch").value;
  const region=land?DE.states[land].name:"Deutschland";
  const name=selected.size===1?wkName([...selected][0]):selected.size?selected.size+" Wahlkreise":region;
  const total=measure(selected.size && selected.size!==ids.length?
    Results.combine([...selected].map(id=>DE.areas[id])):land?DE.states[land]:{votes:DE.state});
  $("rWK").textContent=selected.size?name:"Alle Wahlkreise";
  $("rSelection").replaceChildren(text("span",name),text("span",party()+" · "+$("vote").selectedOptions[0].text));
  if(selected.size) $("rSelection").append(button("Auswahl aufheben ×",()=>{selected.clear();refresh();}));
  $("rStats").replaceChildren(...[
    ["Gültige 2025",number(total.a.valid)],[party()+" 2025",number(total.a.votes)],
    ["Anteil 2025",percent(total.a.share)],["Anteil 2021",percent(total.b.share)],["Veränderung",change(total.delta)]
  ].map(([k,v])=>{const box=text("div","");box.append(text("small",k),text("strong",v));return box;}));
  rows=[];
  const allowed=selected.size?selected:new Set(ids);
  for(const [id,area] of Object.entries(towns?DE.towns:DE.areas)) {
    if(towns?!area.wk.some(n=>allowed.has(String(n))):!allowed.has(id)) continue;
    if(matches(area.name,id,query)) rows.push({id,name:area.name,area,...measure(area)});
  }
  focusRow=rows.length===1?rows[0]:null;
  const level=towns?"Gemeinden":"Wahlkreise";
  $("rTitle").textContent=level+" · "+party();
  $("rSubtitle").textContent=delta?"Veränderung 2021 → 2025 in Prozentpunkten":"Stimmenanteil 2025 in Prozent";
  $("rTableTitle").textContent=number(rows.length)+" "+level+" · "+party();
  const count=f=>number(rows.filter(f).length);
  $("rDownload").disabled=!rows.length;
  $("rCoverage").textContent=rows.length?number(rows.length)+" "+level+" · 2025 mit Briefwahl "+count(r=>r.a.basis==="Gesamt")+
    (towns?" · nur Urne "+count(r=>r.a.basis==="Nur Urne"):"")+" · ohne Parteiwert "+count(r=>r.a.share==null)+
    " · mit Zeitvergleich "+count(r=>r.delta!=null)+(query?" · Suche gilt unterhalb der Kennzahlen.":""):
    "Keine Treffer. Suche oder Gebiet ändern.";
  for(const [id,on] of Object.entries({areas:!towns,towns,share:!delta,delta})) $(id).setAttribute("aria-pressed",on);
  page=0;
  order();
}
function order() {
  const get=columns[sort][1];
  rows.sort((a,b)=>{
    const x=get(a), y=get(b);
    if(x==null || y==null) return (x==null)-(y==null);
    return direction*(typeof x==="string"?x.localeCompare(y,"de"):x-y);
  });
  render();
}
function render() {
  for(const key of ["cockpit","dashboard","chart"]) $(key+"Tab").setAttribute("aria-pressed",tab===key);
  $("rCockpit").hidden=tab!=="cockpit";
  $("rDashboard").hidden=tab!=="dashboard";
  $("trend").hidden=tab!=="chart";
  if(tab==="cockpit") {drawMap();details();return;}
  const start=page*size, slice=rows.slice(start,start+size);
  $("rPages").hidden=rows.length<=size;
  $("rPrev").disabled=!page;
  $("rNext").disabled=start+size>=rows.length;
  $("rRange").textContent=(start+1)+"–"+(start+slice.length)+" von "+number(rows.length);
  if(tab==="chart") {
    const chart=$("trend");
    chart.replaceChildren(text("h2","2021 → 2025 · "+party()),text("p","Gleiche Stimmenbasis je Gebiet · Reihenfolge wie in der Tabelle"));
    for(const r of slice) {
      const item=text("div","");
      item.className="comparison";
      item.append(button(label(r),()=>openRow(r)),text("strong",change(r.delta)));
      if(r.delta==null) item.append(text("small","Kein Vergleich verfügbar"));
      else {
        for(const [year,v] of [["2021",r.y],["2025",r.x]]) {
          const bar=text("div",year+" · "+percent(v.share));
          bar.style.setProperty("--value",v.share+"%");
          item.append(bar);
        }
        item.append(text("small",r.basis));
      }
      chart.append(item);
    }
    return;
  }
  const head=text("tr","");
  columns.forEach(([title],i)=>{
    const th=text("th","");
    th.append(button(title+(sort===i?(direction===1?" ↑":" ↓"):""),()=>{
      direction=sort===i?-direction:i===0?1:-1;sort=i;page=0;order();
    }));
    head.append(th);
  });
  $("rTable").querySelector("thead").replaceChildren(head);
  $("rTable").querySelector("tbody").replaceChildren(...slice.map(r=>{
    const tr=text("tr","");
    columns.forEach(([,get,fmt],i)=>{
      const td=text("td",i?(fmt?fmt(get(r)):get(r)):"");
      if(!i) td.append(button(label(r),()=>openRow(r)));
      tr.append(td);
    });
    return tr;
  }));
  $("rTable").scrollTop=0;
}
function openRow(r) {
  focusRow=r;
  if(tab!=="cockpit") {tab="cockpit";render();}
  else details();
  $("rDetail").scrollIntoView({block:"nearest"});
}
function details() {
  const panel=$("rDetail"), r=focusRow;
  panel.replaceChildren();
  panel.scrollTop=0;
  $("rMap").querySelector(".picked")?.classList.remove("picked");
  if(!r) {
    panel.append(text("h2","Entwicklung seit 2021"),text("p","Veränderung des Stimmenanteils in den angezeigten Gebieten"));
    const groups=[["Zugelegt",v=>v>0],["Unverändert",v=>v===0],["Verloren",v=>v<0],["Ohne Vergleich",v=>v==null]];
    for(const [title,test] of groups) {
      const line=text("p",title);
      line.className="statLine";
      line.append(text("strong",number(rows.filter(r=>test(r.delta)).length)));
      panel.append(line);
    }
    panel.append(text("h3",delta?"Größte Veränderungen":"Höchste Anteile 2025"));
    const value=r=>delta?r.delta:r.a.share;
    const top=rows.filter(r=>value(r)!=null).sort((a,b)=>Math.abs(value(b))-Math.abs(value(a))).slice(0,5);
    for(const row of top) panel.append(button(label(row)+" · "+(delta?change(row.delta):percent(row.a.share))+
      ((delta?row.basis:row.a.basis)==="Nur Urne"?" · nur Urne":""),()=>openRow(row)));
    panel.append(button("Zur vollständigen Tabelle",()=>$("dashboardTab").click()));
    return;
  }
  const picked=map.querySelector('[data-id="'+r.id+'"]');
  if(picked) {
    picked.parentNode.append(picked);
    picked.classList.add("picked");
  }
  panel.append(button("← Übersicht",()=>{focusRow=null;details();}),text("h2",label(r)));
  if(towns) panel.append(text("p","AGS "+r.id+" · WK "+r.area.wk.join(", ")+(r.area.wk.length>1?" · gesamte Stadt":"")));
  for(const [year,v] of [["2025",r.a],["2021",r.b]]) {
    panel.append(text("h3",year+" · "+party()+" · "+percent(v.share)),
      text("p",v.share==null?"Kein separater Parteiwert":number(v.votes)+" von "+number(v.valid)+" gültigen Stimmen · "+v.basis));
  }
  panel.append(text("h3","Veränderung · "+change(r.delta)),text("p",r.delta==null?"Kein vergleichbares Ergebnis":
    r.basis+" · "+percent(r.y.share)+" → "+percent(r.x.share)));
  if(r.difference!=null) panel.append(text("p","Stimmendifferenz auf derselben Basis · "+(r.difference>0?"+":"")+number(r.difference)));
  if(!towns) panel.append(button("Gemeinden im Wahlkreis",()=>{
    selected=new Set([r.id]);$("rSearch").value="";$("towns").click();
  }));
  const link=text("a","Im Wahlatlas öffnen ↗");
  const params=new URLSearchParams({jahr:2025,vergleich:2021,wahl:"btw",partei:party().toLowerCase().replaceAll("ü","ue").replaceAll(" ","-"),[towns?"ags":"wk"]:r.id});
  if(towns) params.set("ebene","gemeinden");
  if($("vote").value) params.set("stimme","1");
  link.href="../deutschland.html#"+params;
  panel.append(link);
}

const map=$("rMap");
let view,home,drag;
function setView() {
  map.setAttribute("viewBox",[view.x-view.w/2,view.y-view.w*355/620,view.w,view.w*710/620].join(" "));
}
function zoom(factor,from={x:0,y:0},to=from) {
  const scale=map.getScreenCTM().a;
  const w=Math.min(900,Math.max(4,view.w/factor));
  view.x+=(from.x-to.x*w/view.w)/scale;
  view.y+=(from.y-to.y*w/view.w)/scale;
  view.w=w;
  setView();
}
pinchMap(map,()=>drag=null,zoom);
map.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY,id:e.target.dataset.id};map.setPointerCapture(e.pointerId);};
map.onpointermove=e=>{
  if(!drag) return;
  if(drag.id && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5) return;
  zoom(1,drag,{x:e.clientX,y:e.clientY});
  drag={x:e.clientX,y:e.clientY};
};
map.onpointercancel=()=>drag=null;
map.onpointerup=()=>{
  const row=rows.find(r=>r.id===drag?.id);
  drag=null;
  if(row) openRow(row);
};
$("rPlus").onclick=()=>zoom(1.6);
$("rMinus").onclick=()=>zoom(1/1.6);
$("rFit").onclick=()=>{view={...home};setView();};
function drawMap() {
  const thresholds=delta?[-5,-2,0,2,5]:[5,10,15,20,30];
  const colors=delta?["#994207","#db8536","#f5cf95","#c1e9d8","#53b79c","#006956"]:
    ["#def4ef","#afe5d5","#6dc8b2","#309f8c","#006956","#003d3a"];
  const legend=$("rLegend");
  legend.replaceChildren();
  [...colors,"#98a5b0"].forEach((color,i)=>{
    const item=text("span",i===6?"Keine Angabe":i? "ab "+thresholds[i-1]:"unter "+thresholds[0]);
    const swatch=text("i","");
    swatch.style.background=color;
    item.prepend(swatch);
    legend.append(item);
  });
  if(towns) legend.append(text("span","● mit Briefwahl · ◆ nur Urne"));
  const svg=tag=>document.createElementNS(map.namespaceURI,tag);
  const background=svg("g"), layer=svg("g");
  for(const area of Object.values(DE.areas)) {
    const path=svg("path");
    path.setAttribute("d",area.path);
    background.append(path);
  }
  background.setAttribute("fill","#e6eded");
  for(const r of rows) {
    const v=delta?r.delta:r.a.share;
    const urn=(delta?r.basis:r.a.basis)==="Nur Urne";
    const node=svg(towns&&!urn?"circle":"path");
    node.dataset.id=r.id;
    if(towns) {
      const [x,y]=r.area.point;
      node.setAttribute("transform","translate("+x+" "+y+")");
      if(urn) node.setAttribute("d","M0 -2.2L2.2 0 0 2.2 -2.2 0Z");
      else node.setAttribute("r",1.75);
    } else node.setAttribute("d",r.area.path);
    node.setAttribute("fill",v==null?"#98a5b0":colors[thresholds.filter(t=>v>=t).length]);
    const title=svg("title");
    title.textContent=label(r)+" · "+(delta?change(v):percent(v))+" · "+(delta?r.basis:r.a.basis);
    node.append(title);
    layer.append(node);
  }
  map.replaceChildren(background,layer);
  const box=layer.getBBox();
  home=rows.length?{x:box.x+box.width/2,y:box.y+box.height/2,w:Math.max(30,box.width,box.height*620/710)*1.04}:{x:310,y:355,w:630};
  view={...home};
  setView();
}
$("rDownload").onclick=()=>{
  const quote=v=>'"'+String(v??"").replaceAll('"','""')+'"';
  const lines=[["Partei","Stimmenart","Ebene",...columns.map(([key,,fmt])=>key+(fmt===percent?" (%)":fmt===change?" (Pp.)":""))].map(quote).join(";")];
  for(const row of rows) {
    const cells=columns.map(([,get,fmt])=>{
      const v=get(row);
      return fmt && v!=null?String(v).replace(".",","):quote(v);
    });
    lines.push([quote(party()),quote($("vote").selectedOptions[0].text),towns?"Gemeinde":"Wahlkreis",...cells].join(";"));
  }
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob(["\ufeff"+lines.join("\r\n")],{type:"text/csv;charset=utf-8"}));
  link.download="BTW-2025-2021-"+party()+".csv";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
};
let draft;
function choices() {
  const ids=districts().filter(id=>matches(DE.areas[id].name,id,$("rFind").value));
  $("rNoMatch").hidden=!!ids.length;
  const count=()=>$("rCount").textContent=draft.size?draft.size+" ausgewählt":"Alle Wahlkreise";
  count();
  $("rChoices").replaceChildren(...ids.map(id=>{
    const item=text("label",wkName(id)), input=document.createElement("input");
    input.type="checkbox";
    input.checked=draft.has(id);
    input.onchange=()=>{if(input.checked) draft.add(id);else draft.delete(id);count();};
    item.prepend(input);
    return item;
  }));
}
$("rWK").onclick=()=>{draft=new Set(selected);$("rFind").value="";choices();$("rChooser").showModal();};
$("rFind").oninput=choices;
$("rAll").onclick=()=>{draft=new Set(districts());choices();};
$("rClear").onclick=()=>{draft.clear();choices();};
$("rCancel").onclick=()=>$("rChooser").close();
$("rApply").onclick=()=>{
  selected=draft.size===districts().length?new Set():draft;
  $("rChooser").close();$("rSearch").value="";refresh();
};
$("info").onclick=()=>$("help").showModal();
for(const key of ["cockpit","dashboard","chart"]) $(key+"Tab").onclick=()=>{tab=key;render();};
for(const id of ["areas","towns"]) $(id).onclick=()=>{
  towns=id==="towns";$("rSearch").value="";
  history.replaceState(null,"",towns?"#ebene=gemeinden":"#ebene=wahlkreise");
  refresh();
};
for(const id of ["share","delta"]) $(id).onclick=()=>{
  delta=id==="delta";sort=delta?2:1;direction=-1;refresh();
};
for(const id of ["rPrev","rNext"]) $(id).onclick=()=>{
  page+=id==="rPrev"?-1:1;render();
  $(tab==="chart"?"trend":"rDashboard").scrollIntoView();
};
$("land").add(new Option("Deutschland",""));
for(const [id,state] of Object.entries(DE.states).sort((a,b)=>a[1].name.localeCompare(b[1].name,"de")))
  $("land").add(new Option(state.name,id));
DE.parties.forEach((name,i)=>$("party").add(new Option(name,i+1,false,i===2)));
$("land").onchange=()=>{selected.clear();$("rSearch").value="";refresh();};
$("vote").onchange=$("party").onchange=refresh;
let timer;
$("rSearch").oninput=()=>{clearTimeout(timer);timer=setTimeout(refresh,180);};
$("rReset").onclick=()=>{
  selected.clear();$("party").value="3";$("vote").value=$("land").value=$("rSearch").value="";
  $("share").click();
};
$("reportView").hidden=false;
refresh();
$("error").hidden=true;
