"use strict";

const reports = (() => {
  const el = id => document.getElementById(id);
  const colors = new Map([
    ["Starke Hochburgen","#005744"],["Wachstumschancen","#20a16d"],
    ["Mobilisierung","#9bd59d"],["Kaum Potential","#a8bac4"],["Kein Potential","#526571"]
  ]);
  let data, selected, rows=[], focus, drag, sort="town", order=1, dashboard;
  const towns = () => el("rLevel").value==="towns";
  const de = (v, digits=1) => v==null ? "–" : v.toLocaleString("de-DE",{minimumFractionDigits:digits,maximumFractionDigits:digits});
  const count = v => de(v,0);
  const pct = v => v==null ? "–" : de(v)+" %";
  const pp = v => v==null ? "–" : (v>0?"+":"")+de(v,2)+" Pp.";
  const ratio = (a,b) => b ? 100*a/b : null;
  // A, B, D, D3, F, F1 ... F21. Never average precinct percentages.
  const share = v => ratio(v[7],v[4]);
  const first = v => ratio(v[3],v[2]);
  const gap = r => r.urn[4] && r.postal[4] ? share(r.postal)-share(r.urn) : null;
  const factor = r => r.votes[7] && r.votes[2] ? first(r.votes)/share(r.votes) : null;
  const town = r => data.towns[r.ags]?.name??"Überörtliche Briefwahl";
  const color = r => colors.get(r.category) || "#00765c";
  const cmp = (a,b) => a.localeCompare(b,"de",{numeric:true});
  const filters = ["rTown","rCategory","rSearch"];
  const map = el("rMap");

  function hide() {
    generation++;
    el("reportView").hidden=true;
    for (const id of ["cockpitTab","dashboardTab"]) el(id).setAttribute("aria-pressed",false);
  }

  const demo=document.body.classList.contains("demo");
  const storeKey=demo?"haustuer:demo:selection":"haustuer:ltw26:selection";
  const defaultWK="7,8,9";
  const wkName=wk=>wk+" · "+data.names[wk];
  const mapped=r=>Number.isFinite(r.x) && Number.isFinite(r.y);
  const turnout=r=>r.complete?ratio(r.votes[1],r.votes[0]):null;
  let generation=0, page=0;
  const pageSize=300;

  function parseWK(raw) {
    if (raw==="ES") return defaultWK;
    if (!raw) {
      try {raw=localStorage.getItem(storeKey);} catch {}
    }
    const ids=(raw||defaultWK).split(",");
    if (demo && !ids.every(k=>["7","8","9"].includes(k))) return defaultWK;
    if (ids.length>70 || !ids.every(k=>/^\d{1,2}$/.test(k) && +k>=1 && +k<=70)) return defaultWK;
    return [...new Set(ids.map(Number))].sort((a,b)=>a-b).join(",");
  }

  async function show(table, raw) {
    const current=++generation;
    const ids=parseWK(raw??data?.selection.join(","));
    charts.hide();
    dashboard=table;
    for (const id of ["wkView","planView","error"]) el(id).hidden=true;
    for (const id of ["wkTab","planTab"]) el(id).setAttribute("aria-pressed",false);
    el("cockpitTab").setAttribute("aria-pressed",!table);
    el("dashboardTab").setAttribute("aria-pressed",table);
    el("reportView").hidden=false;
    try {
      if (!data || data.selection.join(",")!==ids) {
        el("rLoading").hidden=false;
        el("reportView").classList.add("busy");
        const response=await json("/reports?wk="+ids);
        if (current!==generation) return;
        data=response;
        selected=null;
        sort=towns()?"name":"town";
        order=1;
        el("rCategory").replaceChildren(new Option("Alle Kategorien",""), ...Array.from(colors.keys(),k=>new Option(k,k)));
        el("rSearch").value="";
        townOptions();
        el("rWK").disabled=false;
        el("rWK").textContent="Wahlkreise wählen ("+data.selection.length+") ▾";
        const chips=el("rSelection");
        chips.replaceChildren();
        if (data.selection.length>10) chips.append(text("span",data.selection.length===70?"Ganz Baden-Württemberg":data.selection.length+" Wahlkreise ausgewählt"));
        else for (const wk of data.selection) {
          const b=text("button",wkName(wk)+(data.selection.length>1?" ×":""));
          b.title=data.selection.length>1?"Wahlkreis entfernen":"Wahlkreise wählen";
          b.onclick=()=>data.selection.length===1?choose():show(dashboard,data.selection.filter(k=>k!==wk).join(","));
          chips.append(b);
        }
        try {localStorage.setItem(storeKey,ids);} catch {}
      }
      history.replaceState(null,"",(table?"#dashboard=":"#cockpit=")+ids);
      el("rDashboard").hidden=!table;
      el("rCockpit").hidden=table;
      el("reportView").classList.remove("busy");
      render();
    } catch (e) {
      if (current===generation && !el("reportView").hidden) problem(e);
    } finally {
      if (current===generation) {
        el("rLoading").hidden=true;
        el("reportView").classList.remove("busy");
      }
    }
  }

  const chooser=el("rChooser");
  const checks=()=>Array.from(el("rChoices").querySelectorAll("input"));
  const checked=()=>checks().filter(c=>c.checked).map(c=>c.value);
  function updateCount() {
    const n=checked().length;
    el("rCount").textContent=n+" von "+checks().length;
    el("rApply").disabled=!n;
  }
  function choose() {
    el("rFind").value="";
    el("rNoMatch").hidden=true;
    el("rChoices").replaceChildren();
    for (const id of Object.keys(data.names)) {
      const row=text("label","");
      const checkbox=document.createElement("input");
      checkbox.type="checkbox";
      checkbox.value=id;
      checkbox.checked=data.selection.includes(+id);
      row.append(checkbox,wkName(id));
      el("rChoices").append(row);
    }
    updateCount();
    el("rAll").textContent="Alle "+checks().length;
    chooser.showModal();
    el("rChoices").scrollTop=0;
  }
  function chooseSet(ids) {
    for (const c of checks()) c.checked=ids===null || ids.includes(+c.value);
    updateCount();
  }
  el("rFind").oninput=e=>{
    const term=e.target.value.trim().toLowerCase().replace(/^wk\s*/,"").replace(/^0(?=\d)/,"");
    const items=checks();
    for (const c of items) c.parentNode.hidden=/^\d+$/.test(term)?c.value!==term:!wkName(c.value).toLowerCase().includes(term);
    el("rNoMatch").hidden=items.some(c=>!c.parentNode.hidden);
  };
  el("rChoices").onchange=updateCount;
  el("rAll").onclick=()=>chooseSet(null);
  el("rClear").onclick=()=>chooseSet([]);
  el("rES").onclick=()=>chooseSet([7,8,9]);
  el("rCancel").onclick=()=>chooser.close();
  el("rApply").onclick=()=>{chooser.close();show(dashboard,checked().join(","));};
  el("rWK").onclick=choose;

  function townOptions() {
    const items=Object.values(data.towns).sort((a,b)=>cmp(a.name,b.name));
    el("rTown").replaceChildren(new Option("Alle Gemeinden",""),...items.map(r=>new Option(r.name+(r.partial?" (Teilgebiet)":""),r.ags)));
  }

  function render() {
    if (!data) return;
    const [ags,cat,query]=filters.map(id=>el(id).value.trim().toLowerCase());
    el("rCategory").disabled=towns();
    el("rSearch").placeholder=towns()?"Ort oder AGS":"Ort oder Wahllokal";
    rows=(towns()?Object.values(data.towns):data.points).filter(r=>
      (!ags || r.ags===ags) &&
      (towns() || !cat || r.category.toLowerCase()===cat) &&
      [town(r),r.name,r.ags].join(" ").toLowerCase().includes(query));
    if (!rows.includes(selected)) selected=null;
    const sum=key=>rows.reduce((a,r)=>a+r.votes[key],0);
    const unit=(towns()?"Gemeinde":"Wahlstandort")+(rows.length===1?"":towns()?"n":"e");
    const area=data.selection.length===1?wkName(data.selection[0]):data.selection.length+" Wahlkreise";
    const title=rows.length+" "+unit+" · "+(ags?data.towns[ags].name:area);
    const notes=[];
    const missing=rows.filter(r=>!mapped(r)).length;
    if (missing) notes.push(missing+" Einträge ohne Koordinaten: in den Zahlen enthalten, nicht auf der Karte.");
    if (!ags && towns()) {
      const pool=data.points.filter(r=>r.ags==="BW").reduce((n,r)=>n+r.votes[4],0);
      if (pool) notes.push(count(pool)+" überörtliche Briefstimmen nur auf Ebene Wahlstandorte enthalten.");
    }
    const parts=Object.values(data.towns).filter(t=>t.partial && (!ags || t.ags===ags));
    if (parts.length) notes.push("Nur ausgewählte Stadtteile: "+parts.map(t=>t.name).join(", ")+".");
    el("rCoverage").hidden=!notes.length;
    el("rCoverage").textContent=notes.join(" ");
    page=0;
    el("rTitle").textContent=el("rTableTitle").textContent=title;
    el("rSubtitle").textContent=rows.length?"Punkt auswählen für Kennzahlen und Parteienvergleich.":"Keine Treffer. Bitte Filter ändern.";
    el("rStats").replaceChildren();
    for (const [label,value] of [
      ["Wahlbezirke",count(rows.reduce((n,r)=>n+r.count,0))],
      ["Gültige Zweitstimmen",count(sum(4))],
      ["GRÜNE · Zweitstimmen",pct(ratio(sum(7),sum(4)))],
      ["GRÜNE · Erststimmen",pct(ratio(sum(3),sum(2)))],
      ["GRÜNE · Urne / Brief",["urn","postal"].map(k=>pct(ratio(
        rows.reduce((a,r)=>a+r[k][7],0),rows.reduce((a,r)=>a+r[k][4],0)))).join(" / ")]
    ]) {
      const card=text("div","");
      card.append(text("small",label),text("strong",value));
      el("rStats").append(card);
    }
    if (dashboard) return table();
    if (!selected && rows.length===1) selected=rows[0];
    detail();
    fit();
  }

  function metric(parent,label,value) {
    const line=text("div","");
    line.className="rLine";
    line.append(text("span",label),text("b",value));
    parent.append(line);
  }

  function section(parent,title,open=false) {
    const block=text("details","");
    block.open=open;
    block.append(text("summary",title));
    parent.append(block);
    return block;
  }

  function detail() {
    const pane=el("rDetail");
    pane.replaceChildren();
    pane.scrollTop=0;
    if (!rows.length) return pane.append(text("h2","Keine Treffer"));
    if (!selected) {
      pane.append(text("small","LTW 2026 · aktuelle Auswahl"),text("h2","Wahlkreise im Vergleich"),
        text("p","GRÜNE · Anteil an den gültigen Zweitstimmen"));
      const sites=towns()?data.points.filter(p=>rows.some(r=>r.ags===p.ags)):rows;
      for (const wk of data.selection) {
        const part=sites.filter(r=>r.wk===wk);
        if (!part.length) continue;
        const value=ratio(part.reduce((n,r)=>n+r.votes[7],0),part.reduce((n,r)=>n+r.votes[4],0));
        const button=text("button",wkName(wk));
        button.append(text("b",pct(value)));
        button.className="rArea";
        button.onclick=()=>show(false,String(wk));
        pane.append(button);
      }
      if (!towns()) {
        pane.append(text("h3","Standorte nach Kategorie"),
          text("p","Anzahl der Standorte und Anteil an allen gültigen Zweitstimmen der gefilterten Auswahl"));
        const total=rows.reduce((n,r)=>n+r.votes[4],0);
        for (const [label,shade] of colors) {
          const group=rows.filter(r=>r.category===label);
          if (!group.length) continue;
          const weight=group.reduce((n,r)=>n+r.votes[4],0);
          metric(pane,label,group.length+" · "+pct(ratio(weight,total)));
          const bar=text("div","");
          bar.style.cssText="height:5px;border-radius:4px;background:"+shade+";width:"+ratio(weight,total)+"%";
          pane.append(bar);
        }
        pane.append(text("p","Die Kategorien sind keine Prognose zusätzlicher Stimmen."));
      }
      pane.append(text("h3",towns()?"Gemeinde auswählen":"Standort auswählen"));
      const list=text("div","");
      list.id="rList";
      for (const r of [...rows].sort((a,b)=>cmp(town(a),town(b)) || cmp(a.name,b.name))) {
        const b=text("button",(towns()?r.name:town(r)+" · "+r.name)+(mapped(r)?"":" · ohne Kartenpunkt"));
        b.onclick=()=>{selected=r;detail();fit(true);};
        list.append(b);
      }
      pane.append(list);
      return;
    }
    const r=selected, v=r.votes;
    const top=text("div","");
    top.className="line";
    const back=text("button","Übersicht");
    back.className="subtle";
    back.onclick=()=>{selected=null;detail();fit();};
    top.append(text("small","WK "+r.wk+" · "+town(r)),back);
    pane.append(top,text("h2",r.name),text("p",r.count+(r.count===1?" Bezirk":" Bezirke")+" · "+r.kind+
      (towns()?" · AGS "+r.ags:" · "+r.category)));
    const main=text("div","");
    main.className="summary";
    metric(main,"GRÜNE · Zweitstimmen",pct(share(v)));
    metric(main,"Δ Ø / Δ Land",pp(share(v)-data.mean)+" / "+pp(share(v)-data.state));
    pane.append(main);
    metric(pane,"GRÜNE · Erststimmen",pct(first(v)));
    metric(pane,"Erst minus Zweit",first(v)==null?"–":pp(first(v)-share(v)));
    metric(pane,"GRÜNE · Urne / Brief",pct(share(r.urn))+" / "+pct(share(r.postal)));
    if (gap(r)!=null) metric(pane,"Brief minus Urne",pp(gap(r)));
    if (!towns()) {
      metric(pane,"Haustür-Score",de(r.score));
      if (data.towns[r.ags]) {
      const b=text("button","Gemeindeprofil · "+town(r)+" →");
      b.className="subtle";
      b.onclick=()=>{el("rLevel").value="towns";el("rSearch").value="";el("rTown").value=r.ags;levelChange();};
      pane.append(b);
      }
    } else metric(pane,"Wahlbeteiligung",pct(turnout(r)));
    if (!mapped(r)) pane.append(text("p","Für diesen Bezirk fehlen die Koordinaten."));
    const numbers=section(pane,"Stimmen und Kennzahlen");
    metric(numbers,"GRÜNE / gültige Zweitstimmen",count(v[7])+" / "+count(v[4]));
    metric(numbers,"GRÜNE / gültige Erststimmen",count(v[3])+" / "+count(v[2]));
    metric(numbers,"Kandidatenfaktor",de(factor(r),2));
    metric(numbers,"Wählende",count(v[1]));
    metric(numbers,"Wahlberechtigte",count(v[0]||null));
    metric(numbers,"Briefanteil · gültige Zweitstimmen",pct(ratio(r.postal[4],v[4])));
    if (!towns() && r.urn[0]) metric(numbers,"Urnenwählende / Wahlberechtigte",pct(ratio(r.urn[1],r.urn[0])));
    if (towns()) profile(pane,r);
    const parties=section(pane,"Parteien · Zweitstimmen",!towns());
    parties.append(text("p","Stimmen · Anteil · Abstand zu GRÜNE"));
    for (const [name,fill,index] of [...data.parties].sort((a,b)=>v[4+b[2]]-v[4+a[2]])) {
      const n=v[4+index], value=ratio(n,v[4]);
      if (!n) continue;
      metric(parties,name,count(n)+" · "+pct(value)+(index===3?"":" · "+pp(value-share(v))));
      const bar=text("div","");
      bar.style.cssText="height:4px;border-radius:4px;background:"+fill+";width:"+value+"%";
      parties.append(bar);
    }
  }

  function profile(pane,r) {
    if (!r.complete) pane.append(text("p",r.partial?"Nur ausgewählte Wahlkreise. Strukturdaten gelten für die gesamte Stadt.":"Briefwahl nicht vollständig zugeordnet. Kein Vergleich mit früheren Wahlen."));
    if (r.complete) {
    const hist=section(pane,"Landtagswahlen 2011–2026",true);
    hist.append(text("p","GRÜNE (2026: Zweitstimmen) · Wahlbeteiligung"));
    const v=r.votes;
    for (const year of [2011,2016,2021,2026]) {
      const [a,b,n,g]=year===2026?[v[0],v[1],v[4],v[7]]:r.history[year]||[];
      metric(hist,"LTW "+year,pct(ratio(g,n))+" · "+pct(ratio(b,a)));
    }
    }
    const structure=section(pane,"Gemeindestruktur");
    metric(structure,"Einwohner",count(r.population));
    metric(structure,"Frauenanteil",pct(ratio(r.female,r.population)));
    metric(structure,"Einwohner je km²",count(r.density));
    ["Gemeindetyp","Besiedlung","Stadtregion","Arbeitsmarkt"].forEach((label,i)=>{
      if (r.structure[i]) structure.append(text("p",label+": "+r.structure[i]));
    });
    const age=section(pane,"Altersstruktur");
    age.append(text("p","Altersgruppe · Männer / Frauen"));
    for (const [label,m,w] of r.ages||[]) metric(age,label,count(m)+" / "+count(w));
  }

  function columns() {
    return [
      ["name",towns()?"Gemeinde":"Wahlstandort",r=>r.name+(r.partial?" (Teilgebiet)":"")],
      ...towns()?[]:[["town","Gemeinde",town]],
      ["wk","WK",r=>String(r.wk)],["kind","Wahlart",r=>r.kind],
      ...towns()?[["turnout","Beteiligung",turnout,pct]]:
        [["cat","Kategorie",r=>r.category],["score","Score",r=>r.score,de]],
      ["share","GRÜNE 2.",r=>share(r.votes),pct],["mean","Δ Ø",r=>share(r.votes)-data.mean,pp],
      ["state","Δ Land",r=>share(r.votes)-data.state,pp],["first","GRÜNE 1.",r=>first(r.votes),pct],
      ["diff","Δ 1.−2.",r=>first(r.votes)==null?null:first(r.votes)-share(r.votes),pp],
      ["factor","Faktor",factor,v=>de(v,2)],["urn","Urne",r=>share(r.urn),pct],
      ["postal","Brief",r=>share(r.postal),pct],["gap","Δ Brief−Urne",gap,pp],
      ["n","Bezirke",r=>r.count],["g","GRÜNE Stimmen",r=>r.votes[7],count],
      ["valid","Gültige 2.",r=>r.votes[4],count],["voters","Wählende",r=>r.votes[1],count],
      ["eligible","Wahlberechtigte",r=>r.votes[0]||null,count],["ags","AGS",r=>r.ags],
      ...data.parties.filter(p=>p[2]!==3).map(([name,,i])=>["f"+i,name,r=>ratio(r.votes[i+4],r.votes[4]),pct])
    ];
  }

  function table() {
    const cols=columns(), key=cols.find(c=>c[0]===sort)[2];
    rows.sort((a,b)=>{
      const x=key(a),y=key(b);
      if (x==null || y==null) return (x==null)-(y==null);
      return order*(typeof x==="string"?cmp(x,y):x-y) || cmp(a.name,b.name);
    });
    const head=text("tr","");
    for (const [id,label] of cols) {
      const th=text("th",""), b=text("button",label+(sort===id?(order===1?" ↑":" ↓"):""));
      b.onclick=()=>{order=sort===id?-order:1;sort=id;page=0;table();};
      if (sort===id) th.setAttribute("aria-sort",order===1?"ascending":"descending");
      th.append(b);
      head.append(th);
    }
    el("rTable").querySelector("thead").replaceChildren(head);
    const body=el("rTable").querySelector("tbody");
    body.replaceChildren();
    const start=page*pageSize;
    el("rPages").hidden=rows.length<=pageSize;
    el("rPrev").disabled=!page;
    el("rNext").disabled=start+pageSize>=rows.length;
    el("rRange").textContent=(start+1)+"–"+Math.min(start+pageSize,rows.length)+" von "+rows.length;
    for (const r of rows.slice(start,start+pageSize)) {
      const tr=text("tr","");
      if (r===selected) tr.className="chosen";
      for (const [id,,get,display=String] of cols) {
        const td=text("td","");
        if (id==="name") {
          const b=text("button",get(r));
          b.onclick=()=>{selected=r;show(false);};
          td.append(b);
        } else td.textContent=display(get(r));
        tr.append(td);
      }
      body.append(tr);
    }
    el("rTable").scrollTop=0;
    el("rDownload").disabled=!rows.length;
  }

  el("rPrev").onclick=()=>{page--;table();};
  el("rNext").onclick=()=>{page++;table();};
  el("rDownload").onclick=()=>{
    const cols=columns();
    const lines=[cols.map(c=>c[1]), ...rows.map(r=>cols.map(([,,get])=>{
      const v=get(r);
      if (typeof v==="number") return String(+v.toFixed(4)).replace(".",",");
      return /^[\s]*[=+@-]/.test(v)?"'"+v:v??"";
    }))];
    if (demo) for (const [i,row] of lines.entries()) row.unshift(i?"Fiktive Daten":"DEMO");
    const csv=lines.map(row=>row.map(v=>'"'+v.replaceAll('"','""')+'"').join(";")).join("\r\n");
    const a=text("a","");
    a.download=(demo?"DEMO_":"")+"LTW_2026_"+(data.selection.length===70?"BW":"WK"+data.selection.join("-"))+"_"+el("rLevel").value+".csv";
    a.href=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}));
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };

  function fit(close=false) {
    const coords=rows.filter(mapped).map(r=>[r.x,r.y]);
    if (!coords.length || !filters.some(id=>el(id).value)) {
      for (const shape of Object.values(data.borders)) coords.push(...shape.flat(2));
    }
    if (!coords.length) coords.push([9.35,48.65]);
    const xs=coords.map(p=>p[0]),ys=coords.map(p=>p[1]);
    const x=Math.min(...xs), y=Math.min(...ys), w=Math.max(...xs)-x, h=Math.max(...ys)-y;
    focus={x:x+w/2,y:y+h/2,k:Math.min(55000,700/(w*.66),490/h)};
    if (selected && mapped(selected) && (close || rows.length>1)) focus={x:selected.x,y:selected.y,k:Math.max(focus.k,35000)};
    draw();
  }

  function draw() {
    const svg=(tag,attrs)=>{
      const node=document.createElementNS("http://www.w3.org/2000/svg",tag);
      for (const [k,v] of Object.entries(attrs)) node.setAttribute(k,v);
      map.append(node);
      return node;
    };
    const x=a=>Math.round(400+(a-focus.x)*.66*focus.k);
    const y=b=>Math.round(280-(b-focus.y)*focus.k);
    map.replaceChildren();
    el("rTip").hidden=true;
    const showRoads=false;
    for (const [id,shape] of Object.entries(data.borders)) {
      const d=shape.flat().map(ring=>"M"+ring.map(([a,b])=>x(a)+","+y(b)).join(" ")+"Z").join("");
      svg("path",{d,fill:["#e8f1e4","#dcefe9","#e6f0f3"][+id%3],"fill-opacity":showRoads ? .11 : 1,stroke:"#87a8a2","fill-rule":"evenodd"});
    }
    const used=[];
    const visible=rows.filter(mapped).sort((a,b)=>(a===selected)-(b===selected));
    for (const r of visible) {
      const cx=x(r.x),cy=y(r.y);
      if (cx<0 || cy<0 || cx>800 || cy>560) continue;
      const pin=svg("circle",{cx,cy,r:r===selected?11:focus.k<600?2.7:towns()?8:6,fill:color(r),stroke:r===selected?"#102936":"white","stroke-width":r===selected?3:1.6});
      pin.onclick=()=>{selected=r;detail();draw();};
      const tip=el("rTip");
      pin.onpointermove=e=>{
        const box=map.getBoundingClientRect();
        tip.textContent=town(r)+(towns()?"":" · "+r.name)+" · "+pct(share(r.votes));
        tip.hidden=false;
        tip.style.left=Math.max(2,Math.min(box.width-tip.offsetWidth-4,e.clientX-box.left+12))+"px";
        tip.style.top=Math.max(3,e.clientY-box.top-tip.offsetHeight-9)+"px";
      };
      pin.onpointerleave=()=>tip.hidden=true;
    }
    const seen=new Set();
    for (const r of visible.reverse()) {
      const local=!towns() && focus.k>=23000;
      if (!local && seen.has(r.ags)) continue;
      const label=local && r.name.length<=36?r.name:town(r), w=label.length*8.2, cy=y(r.y),cx=x(r.x);
      if (cx<0 || cy<0 || cx>800 || cy>560) continue;
      const left=Math.max(4,Math.min(796-w,cx-w/2)), top=cy<35?cy+28:cy-15;
      if (used.some(([l,t])=>Math.abs(top-t)<22 && left<l+175 && left+w+10>l)) continue;
      svg("text",{x:left,y:top}).textContent=label;
      used.push([left,top]);seen.add(r.ags);
    }
    el("rLegend").replaceChildren();
    for (const [name,fill] of towns()?[["Gemeinde","#00765c"]]:colors) {
      const label=text("span",name),dot=text("i","");
      dot.style.background=fill;label.prepend(dot);el("rLegend").append(label);
    }
  }
  map.setAttribute("viewBox","0 0 800 560");
  pinchRegion(map,()=>focus,"k",90,300000,()=>{drag=null;},draw);
  map.onpointerdown=e=>{
    if (!focus || e.target.tagName==="circle") return;
    map.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,origin:{...focus}};
  };
  map.onpointermove=e=>{
    if (!drag) return;
    const scale=focus.k*map.getScreenCTM().a;
    focus.x=drag.origin.x-(e.clientX-drag.x)/(.66*scale);
    focus.y=drag.origin.y+(e.clientY-drag.y)/scale;
    draw();
  };
  map.onpointerup=map.onpointercancel=()=>{drag=null;};
  el("rPlus").onclick=()=>{focus.k=Math.min(300000,focus.k*1.7);draw();};
  el("rMinus").onclick=()=>{focus.k=Math.max(90,focus.k/1.7);draw();};
  el("rFit").onclick=()=>{selected=null;detail();fit();};
  function levelChange() {
    el("rCategory").value="";
    sort=towns()?"name":"town";
    order=1;
    selected=null;
    render();
  }
  el("rLevel").onchange=levelChange;
  el("rTown").onchange=el("rCategory").onchange=el("rSearch").oninput=()=>{selected=null;render();};
  el("rReset").onclick=()=>{
    for (const id of filters) el(id).value="";
    townOptions();
    levelChange();
  };
  el("cockpitTab").onclick=()=>show(false);
  el("dashboardTab").onclick=()=>show(true);
  return {hide,show};
})();
