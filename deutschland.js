"use strict";
// Shared rendering, pan/zoom and vote arithmetic live in atlas.js.
let visibleWk, visibleTowns, sortColumn = 2, descending = true, expanded = false;
let tableCache, pointScale;
const colors = {
  SPD:"#c52332", CDU:"#253746", CSU:"#174986", GRÜNE:"#007556", FDP:"#996902",
  AfD:"#006bb4", "Die Linke":"#ad2366", BSW:"#773061", "FREIE WÄHLER":"#aa5600", Volt:"#652db3"
};
function deParties() {
  return window.DE.parties.map(name => [name.toLowerCase().replace("ü","ue").replaceAll(" ","-"),
                                         name,colors[name] || "#546b80"]);
}

function deRestore(params) {
  const land = params.get("land");
  ui.land = ui.ags.slice(0,2) || areas[ui.wk]?.land || (Object.hasOwn(DE.states,land) ? land : "");
  ui.dots = params.get("ebene") === "gemeinden";
}

const townLabel = id => towns[id].name + " · " + id;
function suggest(query) {
  const term = query.trim().toLocaleLowerCase("de");
  const matches = [];
  for (const id of visibleTowns) {
    if (id.startsWith(term) || towns[id].name.toLocaleLowerCase("de").includes(term)) {
      matches.push(new Option("",townLabel(id)));
      if (matches.length >= 100) break;
    }
  }
  $("matches").replaceChildren(...matches);
}

function deSetup() {
  $("coverage").textContent = number(townsAZ.length) + " Gemeinden";
  $("completeness").textContent = ["2021","2025"].map(y => {
    const full = townsAZ.filter(id => DE.towns[id].votes[y]).length;
    const urn = townsAZ.filter(id => !DE.towns[id].votes[y] && DE.towns[id].urn[y]).length;
    return y + ": " + number(full) + " Gemeinden mit Gesamtergebnis, " + number(urn) +
      " nur Urne, " + number(townsAZ.length-full-urn) + " ohne separates Ergebnis.";
  }).join(" ");
  const lands = Object.entries(DE.states).map(([id,a])=>[id,a.name]).sort((a,b)=>a[1].localeCompare(b[1],"de"));
  options("land",[["","Deutschland"],...lands],"");
  function region(land) {
    ui.land = land;
    ui.dots = false;
    selectPlace("");
  }
  $("land").onchange = e => region(e.target.value);
  $("all").onclick = () => {region(""); $("canvas").scrollIntoView({block:"center"});};
  $("back").onclick = () => {
    if (ui.ags) selectPlace(ui.wk);
    else region(ui.wk ? ui.land : "");
  };
  $("reset").onclick = () => {
    Object.assign(ui,{year:"2025",compare:"2021",first:false,party:2,mode:"anteil"});
    sortColumn=2; descending=true; expanded=false;
    region("");
  };
  $("town").onfocus = e => {e.target.select(); suggest("");};
  $("town").oninput = e => {
    const query = e.target.value;
    if (!query && ui.ags) return selectPlace(ui.wk);
    const id = query.slice(-8);
    if (towns[id] && visibleTowns.includes(id) && (query === id || query === townLabel(id))) {
      selectPlace(ui.wk,id);
      e.target.blur();
    } else suggest(query);
  };
  $("town").onkeydown = e => {
    if (e.key === "Escape") $("town").value = "";
    if (e.key !== "Enter") return;
    const matches = $("matches").options;
    if (matches.length === 1) {
      selectPlace(ui.wk,matches[0].value.slice(-8));
      e.target.blur();
    }
  };
  $("town").onblur = () => {$("town").value = ui.ags ? townLabel(ui.ags) : "";};
  [...$("layer").children].forEach((b,i) => b.onclick = () => {
    ui.dots = !!i;
    if (!ui.dots) ui.ags = "";
    render(true);
  });
  $("more").onclick = () => {expanded=!expanded; drawResults(); deDetails();};
  $("dots").onclick = e => {
    const id=e.target.dataset.id;
    if (id && !dragged) selectPlace(ui.wk,id);
  };
  $("dots").onpointermove = e => {
    const id=e.target.dataset.id;
    if (id) showTip(e,towns[id],towns[id].name + " · WK " + towns[id].wk.map(code).join("/"));
  };
  $("dots").onpointerout = () => $("tip").hidden=true;
}

function deFilters(params) {
  if (ui.land) params.set("land",ui.land);
  if (ui.dots) params.set("ebene","gemeinden");
  $("land").value = ui.land;
  visibleWk = Object.keys(areas).filter(id=>!ui.land || areas[id].land === ui.land);
  visibleTowns = townsAZ.filter(id=>id.startsWith(ui.land) && (!ui.wk || towns[id].wk.includes(+ui.wk)));
  options("wk",[["","Alle " + visibleWk.length + " Wahlkreise"],...visibleWk.map(id=>[id,wkTitle(id)])],ui.wk);
  $("town").value = ui.ags ? townLabel(ui.ags) : "";
  $("town").placeholder = number(visibleTowns.length) + " Orte · Name / AGS";
  [...$("layer").children].forEach((b,i)=>selected(b,ui.dots===!!i));
  $("tip").hidden=true;
}

function deUrn(town, compare = isDelta()) {
  const v=resultVotes(town,currentYear(),compare);
  return !!v && v===town.urn[currentYear()];
}

function deBasis(town) {
  if (!resultVotes(town,currentYear(),isDelta())) return "Kein eigenes Gemeindeergebnis";
  return deUrn(town) ? "Nur Urnenwahl · ohne Briefwahl" : "Gesamtergebnis · Urne und Brief";
}

function deDetails() {
  const a = current();
  const votes = resultVotes(a,currentYear(),isDelta());
  const compareUrn = ui.ags && deUrn(a,true);
  const mixed = compareUrn && !deUrn(a);
  $("basis").hidden = !ui.ags;
  $("urnComparison").hidden = !mixed;
  $("base").hidden = $("change").hidden = !!mixed;
  $("back").hidden = !ui.land;
  $("back").textContent = ui.ags && ui.wk ? "Zum Wahlkreis" : ui.wk || ui.ags ? "Zum Bundesland" : "Deutschland";
  if (!ui.wk && !ui.ags) $("level").textContent = ui.land ? "Bundesland" : "Bundesübersicht";
  if (ui.ags) $("level").textContent = "Gemeinde · " + ui.ags;
  const notes=[];
  if (ui.dots && !ui.ags) notes.push("Punkte: Gemeindeergebnisse. Die Kennzahlen hier gelten für das gesamte ausgewählte Gebiet.");
  if (ui.ags) {
    $("basis").textContent=deBasis(a);
    $("basis").classList.toggle("urn",deUrn(a));
    if (compareUrn) {
      $("history").textContent += " · nur Urne";
      $("diff").textContent = "Δ Urne zu " + ui.compare + " · PP";
      if (mixed) {
        const change=difference(a);
        $("urnComparison").textContent = "Vergleich nur Urnenwahl: " + ui.compare + " · " +
          pct(share(a,ballot(ui.compare),ui.party,true)) + " → " + ui.year + " · " +
          pct(share(a,currentYear(),ui.party,true)) + (change==null ? "" : " (" + delta(change) + " PP)") +
          ". Auch die Differenzen der Parteien beziehen sich nur auf die Urne.";
      }
    }
    notes.push("WK " + a.wk.map(code).join(" / ") + (a.wk.length > 1 ? " · Ergebnis der gesamten Stadt." : "."));
    for (const y of years) {
      if (!a.votes[y] && a.urn[y]) notes.push(y + ": Briefwahl nicht separat zuordenbar.");
      else if (!a.votes[y]) notes.push(y + (a.pooled.includes(y) ? ": Gemeinsame Auszählung, kein separates Urnenergebnis." : ": Kein sicher zugeordnetes Gemeindeergebnis."));
      else if (compareUrn && a.urn[y]) notes.push(y + ": Gesamtergebnis unter „Anteil“, Vergleich nur mit Urnenstimmen.");
    }
  } else notes.push("Beide Wahlen auf dem Wahlkreisstand 2025.");
  if (resultVotes(a,ballot(ui.compare),true) && share(a,ballot(ui.compare),ui.party,true) == null)
    notes.push(ui.compare + ": kein gesondertes Ergebnis für " + part()[1] + ".");
  if (part()[1] === "Übrige") notes.push("Sammelgruppe mit wechselnder Zusammensetzung.");
  $("note").textContent = notes.join(" ");
  let n=0;
  for (const b of $("bars").children) {
    const index=+b.id.slice(3);
    const value=votes?.[index+1];
    b.hidden = value == null || (++n>7 && !expanded && index!==ui.party);
    if (value != null) b.title = number(value) + " Stimmen · " + (compareUrn ? "Vergleich nur Urne · " : "") + b.title;
  }
  $("more").hidden=n<=7;
  $("more").textContent=expanded ? "Weniger anzeigen" : "Alle " + n + " Ergebnisse anzeigen";
  $("profile").hidden = !ui.ags;
  if (ui.ags) {
    $("facts").textContent = number(a.population)+" Einwohner · "+number(a.size)+" km² · "+
      number(Math.round(a.population/a.size))+" Einwohner/km²";
    $("structure").textContent = [a.kind,a.density,a.region && a.region!=="Keine FUA" ? "Stadtregion "+a.region : ""].filter(Boolean).join(" · ");
    $("ages").replaceChildren();
    if (a.ages) {
      const labels=["0–17","18–29","30–49","50–64","65+"];
      a.ages.forEach((v,i)=>{
        const row=document.createElement("div");
        row.innerHTML="<span></span><i></i><b></b>";
        row.firstChild.textContent=labels[i]+" Jahre";
        row.children[1].style.width=100*v/a.population+"%";
        row.lastChild.textContent=pct(100*v/a.population);
        row.title=number(v)+" Personen";
        $("ages").append(row);
      });
    } else $("ages").textContent="Keine vollständige Altersverteilung.";
  }
  deTable();
}

function deMap(refit) {
  const items = ui.dots ? visibleTowns.map(id=>towns[id]) : visibleWk.map(id=>areas[id]);
  const values = items.map(mapValue).filter(n=>n!=null);
  const paint=colorRamp(values,items.length);
  if (ui.dots) {
    for (const [label,cls] of [["Gesamt",""],["Nur Urne","urn"]]) {
      const key=document.createElement("span");
      key.className="basis-key "+cls;
      key.textContent=label;
      $("legend").append(key);
    }
  }
  $("maptitle").textContent = part()[1] + " · " + ui.year + (isDelta() ? " gegenüber " + ui.compare : "");
  $("subtitle").textContent = (ui.dots ? number(values.length)+" von "+number(items.length)+" Gemeinden mit Wert" :
    visibleWk.length+" Wahlkreise") + " · " + (ui.first ? "Erststimmen" : "Zweitstimmen") + (isDelta() ? " in PP" : " in %");
  for (const [id,a] of Object.entries(areas)) {
    const path=$("wk"+id);
    const active=ui.wk===id || !!towns[ui.ags]?.wk.includes(+id);
    path.classList.toggle("selected",active);
    path.style.display=ui.land && ui.land!==a.land ? "none" : "";
    path.setAttribute("fill",ui.dots ? "#dbe6e9" : paint(mapValue(a)));
    if (active) $("regions").append(path);
  }
  if (refit) {
    if (ui.ags) {
      [cx,cy]=towns[ui.ags].point;
      zoom=30;
    } else if (ui.land) {
      const box = (ui.wk ? $("wk"+ui.wk) : $("regions")).getBBox();
      cx=box.x+box.width/2; cy=box.y+box.height/2;
      zoom=Math.min(120,560/box.width,646/box.height);
    } else { cx=310; cy=355; zoom=1; }
  }
  $("dots").replaceChildren();
  if (ui.dots) {
    const fragment = document.createDocumentFragment();
    const ids = [...visibleTowns].sort((a,b)=>towns[a].population-towns[b].population);
    for (const id of ids) {
      const a = towns[id], val = mapValue(a);
      const urn=val!=null && deUrn(a);
      const [x,y]=a.point;
      const location=urn ? {transform:"translate("+x+" "+y+") rotate(45)"} : {cx:x,cy:y};
      const dot=svg(urn ? "rect" : "circle",{...location,"data-id":id,
        fill:val==null ? "#a4b1b8" : paint(val),class:id===ui.ags ? "pin" : ""},fragment);
      dot.dataset.radius = Math.min(7,1.65+Math.sqrt(a.population)/110);
    }
    $("dots").append(fragment);
    pointScale=null;
    if (ui.ags) $("dots").append($("dots").querySelector(".pin"));
  }
  view();
}

function deView() {
  const scale=Math.pow(zoom,.68);
  if (ui.dots && pointScale!==scale) {
    for (const dot of $("dots").children) {
      const radius=dot.dataset.id===ui.ags ? 10/zoom : Math.min(10/zoom,+dot.dataset.radius/scale);
      if (dot.localName==="rect") {
        const side=radius*1.72;
        dot.setAttribute("x",-side/2);
        dot.setAttribute("y",-side/2);
        dot.setAttribute("width",side);
        dot.setAttribute("height",side);
      } else dot.setAttribute("r",radius);
    }
    pointScale=scale;
  }
  $("labels").replaceChildren();
  const major=["02000000","11000000","09162000","08111000","05315000","06412000","14713000","03241001"];
  for (const id of ui.ags ? [ui.ags] : zoom<1.6 ? major : []) {
    const town=towns[id];
    if (!town || !id.startsWith(ui.land)) continue;
    const [x,y]=town.point;
    const g=svg("g",{transform:"translate("+x+" "+y+") scale("+1/zoom+")"},$("labels"));
    const left=x>cx+130/zoom;
    svg("text",{x:left ? -10 : 10,y:-7,"text-anchor":left ? "end" : "start"},g).textContent=town.name.split(",")[0];
  }
}

function voteColumns(area,key) {
  const v=area.votes[key];
  const high=Math.max(...v.slice(1));
  const winner=parties.filter((_,i)=>v[i+1]===high).map(p=>p[1]).join(" / ");
  const value=share(area,key), top=100*high/v[0];
  return [v[0],value,winner,top,value==null ? null : top-value];
}

function deTable() {
  const cache = [ui.land,ui.year,ui.party,sortColumn,descending].join("/");
  $("all").hidden=!ui.land;
  if (tableCache===cache) return;
  tableCache=cache;
  $("tabletitle").textContent = "Wahlkreisvergleich · " + (DE.states[ui.land]?.name || "Deutschland") + " " + ui.year;
  const headers=["Gültig",part()[1],"Platz 1","Anteil","Abstand"];
  $("columns").replaceChildren();
  ["Wahlkreis",...headers,...headers].forEach((name,i)=>{
    const th=document.createElement("th"), b=document.createElement("button");
    const sorted=sortColumn===i;
    b.textContent=name+(sorted ? descending ? " ↓" : " ↑" : "");
    if (sorted) th.setAttribute("aria-sort",descending ? "descending":"ascending");
    b.onclick=()=>{descending=sorted ? !descending : ![0,3,5,8,10].includes(i);sortColumn=i;deTable();};
    th.append(b);
    $("columns").append(th);
  });
  const rows=visibleWk.map(id=>[+id,...voteColumns(areas[id],ui.year),...voteColumns(areas[id],ui.year+"e")]);
  rows.sort((a,b)=>{
    const x=a[sortColumn],y=b[sortColumn];
    if (x==null || y==null) return (x==null)-(y==null);
    return (descending ? -1 : 1)*(typeof x==="string" ? x.localeCompare(y,"de") : x-y);
  });
  const format=[number,pct,String,pct,n=>n==null ? "–" : decimal(n)+" PP"];
  const fragment=document.createDocumentFragment();
  for (const [id,...values] of rows) {
    const tr=document.createElement("tr"), b=document.createElement("button");
    b.textContent=wkTitle(id);
    b.onclick=()=>{selectPlace(id);$("canvas").scrollIntoView({block:"center"});};
    tr.insertCell().append(b);
    values.forEach((v,i)=>tr.insertCell().textContent=format[i%5](v));
    fragment.append(tr);
  }
  $("rows").replaceChildren(fragment);
  $("rows").parentElement.parentElement.scrollTop=0;
}
