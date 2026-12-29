"use strict";

const charts = (() => {
  const demo=document.body.classList.contains("demo");
  const groupLabel=demo?"Testgruppe":"WK 261 / 262";
  const get=id=>document.getElementById(id);
  const choice=get("chartChoice"), svg=get("chartSvg"), box=get("chartScroll");
  const detail=get("chartDetails"), key=get("chartKey");
  const palette={CDU:"#273443","GRÜNE":"#008357",AfD:"#087fc0",SPD:"#d13436",
    FDP:"#d79800",LINKE:"#b12681",Sonstige:"#82929d"};
  const groups={
    gtu:["10","20","30","40","50"],
    aav:["IIa","IIb","IIc","IVd","IIIa"],
    size:["< 5 Tsd.","5–10 Tsd.","10–20 Tsd.","20–50 Tsd.","50–100 Tsd.","100–500 Tsd.","≥ 500 Tsd."]
  };
  const partyNames=Object.keys(palette);
  const disabled=new Set();
  const amount=n=>n.toLocaleString("de-DE");
  const pct=(n,d=1)=>n==null?"–":n.toLocaleString("de-DE",{minimumFractionDigits:d,maximumFractionDigits:d})+" %";
  const date=s=>s.split("-").reverse().join(".");
  const institute=s=>s.replace("ForschungsgruppeWahlen","Forschungsgruppe Wahlen").replace("Infratestdimap","Infratest dimap");
  let surveys, towns, selection, width, request=0, exportLabels, pollStatus, refreshTimer;
  const height=390, left=53, top=19, bottom=height-42;
  const isPoll=()=>choice.value==="polls";

  function hide() {
    clearTimeout(refreshTimer);
    request++;
    get("chartView").hidden=true;
    get("chartTab").setAttribute("aria-pressed",false);
  }

  async function loadPolls(current) {
    const data=await json("/polls");
    if (current!==request) return;
    const old=get("pollInstitute").value;
    const latest=!selection || selection===surveys?.at(-1);
    surveys=data.rows;
    selection=latest?null:surveys.find(r=>r.date===selection.date && r.institute===selection.institute);
    const names=[...new Set(surveys.map(r=>r.institute))].sort();
    get("pollInstitute").replaceChildren(new Option("Alle Institute",""),...names.map(n=>new Option(institute(n),n)));
    if (names.includes(old)) get("pollInstitute").value=old;
    if (demo) return;
    const checked=data.checked?new Date(data.checked*1000).toLocaleString("de-DE",{dateStyle:"short",timeStyle:"short"}):"–";
    pollStatus="Zuletzt geprüft: "+checked+" · "+(data.status==="failed"?"Abruf fehlgeschlagen, letzter Stand · neuer Versuch in einer Stunde":
      data.status==="ok"?"Automatischer Abruf alle 6 Stunden":"Aktualisierung läuft …");
    clearTimeout(refreshTimer);
    refreshTimer=setTimeout(async()=>{
      if (current!==request) return;
      try {
        await loadPolls(current);
        if (current===request) render();
      } catch {
        if (current===request) get("chartSource").textContent="Lokaler Server nicht erreichbar. Letzter Stand bleibt sichtbar.";
      }
    },data.status==="checking" || data.status==="pending"?4000:300000);
  }

  async function show(id) {
    const current=++request;
    reports.hide();
    for (const v of ["wkView","planView","error","chartCard"]) get(v).hidden=true;
    for (const tab of ["wkTab","planTab"]) get(tab).setAttribute("aria-pressed",false);
    get("chartView").hidden=false;
    get("chartTab").setAttribute("aria-pressed",true);
    choice.value=Array.from(choice.options).some(o=>o.value===id)?id:"polls";
    history.replaceState(null,"","#diagramm="+choice.value);
    get("periodLabel").hidden=get("instituteLabel").hidden=!isPoll();
    get("townLabel").hidden=isPoll();
    get("saveChart").disabled=true;
    get("chartSource").textContent="Lokale Daten werden geladen …";
    try {
      if (isPoll()) {
        await loadPolls(current);
        if (current!==request) return;
      } else if (!isPoll() && !towns) {
        const data=await json("/charts");
        if (current!==request) return;
        towns=data;
        groups.rss=Object.keys(data.labels.rss).sort();
        const sorted=[...towns.points].sort((a,b)=>a.name.localeCompare(b.name,"de"));
        get("chartTown").replaceChildren(new Option("Alle Gemeinden",""),...sorted.map(r=>new Option(r.name+" · "+r.ags,r.ags)));
      }
      get("chartCard").hidden=false;
      box.scrollLeft=0;
      render();
    } catch (e) {
      if (current!==request) return;
      get("chartSource").textContent="";
      problem(e);
    }
  }

  function draw(tag,attrs={},label="",parent=svg) {
    const item=document.createElementNS("http://www.w3.org/2000/svg",tag);
    for (const [k,v] of Object.entries(attrs)) item.setAttribute(k,v);
    if (label) item.textContent=label;
    parent.append(item);
    return item;
  }

  function label(x,y,value,anchor="middle",parent=svg) {
    return draw("text",{x,y,"font-size":12,"text-anchor":anchor,fill:"#47606d"},value,parent);
  }

  function axes(max,step) {
    const y=n=>bottom-n/max*(bottom-top);
    for (let n=0;n<=max;n+=step) {
      label(left-9,y(n)+4,n+" %","end");
      draw("line",{x1:left,x2:width-20,y1:y(n),y2:y(n),stroke:n?"#e1e9ed":"#a5bac1"});
    }
    return y;
  }

  function legend(title,fill,button=false) {
    const item=text(button?"button":"span",title);
    const dot=text("i","");
    dot.style.backgroundColor=fill;
    item.prepend(dot);
    key.append(item);
    if (!disabled.has(title)) exportLabels.push([title,fill]);
    return item;
  }

  function metric(name,value) {
    const row=text("div","");
    row.className="line";
    row.append(text("span",name),text("b",value));
    detail.append(row);
    return row;
  }

  function table(title,heads,rows,open=false) {
    const list=text("details","");
    list.open=open;
    const table=text("table","");
    list.append(text("summary",title),table);
    for (const [i,row] of [heads,...rows].entries()) {
      const tr=text("tr","");
      for (const cell of row) tr.append(text(i?"td":"th",cell));
      table.append(tr);
    }
    get("chartTable").replaceChildren(list);
  }

  function polls() {
    const period=get("pollPeriod").value, filter=get("pollInstitute").value;
    const rows=surveys.filter(r=>(period==="2026"?r.date.startsWith(period):r.date.slice(0,4)>=period) && (!filter || filter===r.institute));
    get("chartTitle").textContent=demo?"Sonntagsfrage · Fiktive Umfragen":"Landtagswahl · Sonntagsfrage in Baden-Württemberg";
    get("chartSource").textContent=demo?"Fiktive Umfragen · Keine Live-Abfrage · Gleiche Abstände je Veröffentlichung":pollStatus+" · Quelle: wahlrecht.de · Letzte gespeicherte Umfrage: "+date(surveys.at(-1).date)+
      ". Die Abstände auf der Achse entsprechen der Reihenfolge der Umfragen, nicht der verstrichenen Zeit.";
    get("chartSub").textContent=rows.length?rows.length+" Umfrage"+(rows.length===1?"":"n")+" · "+
      date(rows[0].date)+" – "+date(rows.at(-1).date)+" · "+(filter?institute(filter):"Alle Institute"):
      "Keine Umfrage in dieser Auswahl. Bitte Zeitraum oder Institut ändern.";
    if (!rows.length) {
      box.hidden=true;
      get("saveChart").disabled=true;
      return;
    }
    get("chartHint").textContent="Parteinamen zum Ausblenden anklicken. Mit Maus, Finger oder Pfeiltasten eine Umfrage auswählen.";
    const visible=partyNames.filter(n=>!disabled.has(n));
    for (const name of partyNames) {
      const b=legend(name,palette[name],true);
      b.setAttribute("aria-pressed",!disabled.has(name));
      b.disabled=visible.length===1 && visible.includes(name);
      b.onclick=()=>{
        if (disabled.has(name)) disabled.delete(name);
        else disabled.add(name);
        render();
        key.children[partyNames.indexOf(name)].focus();
      };
    }
    const max=Math.max(10,...rows.flatMap(r=>visible.map(n=>r.values[n]||0)));
    const y=axes(Math.ceil(max/5)*5,5);
    const x=i=>rows.length===1?width/2:left+6+i*(width-left-38)/(rows.length-1);
    const ticks=Math.min(rows.length,Math.floor((width-left)/100));
    for (let j=0;j<ticks;j++) {
      const i=ticks===1?0:Math.round(j*(rows.length-1)/(ticks-1));
      label(x(i),bottom+26,date(rows[i].date),ticks===1?"middle":j===0?"start":j===ticks-1?"end":"middle");
    }
    for (const n of visible) {
      let d="",pen="M";
      rows.forEach((r,i)=>{
        if (r.values[n]==null) {pen="M";return;}
        d+=pen+x(i)+","+y(r.values[n]);pen="L";
      });
      draw("path",{d,fill:"none",stroke:palette[n],"stroke-width":2,"stroke-linejoin":"round"});
      rows.forEach((r,i)=>{
        if (r.values[n]!=null) draw("circle",{cx:x(i),cy:y(r.values[n]),r:rows.length>40?2.3:3.5,fill:palette[n]});
      });
    }
    const cursor=draw("g",{"data-pointer":1});
    let index=-1;
    function inspect(i) {
      if (index===i) return;
      index=i;
      const r=selection=rows[i];
      cursor.replaceChildren();
      draw("line",{x1:x(i),x2:x(i),y1:top,y2:bottom,stroke:"#748a96","stroke-dasharray":"4 4"},"",cursor);
      detail.replaceChildren(text("small","Umfrage "+(i+1)+" von "+rows.length),text("h2",date(r.date)),text("p",institute(r.institute)));
      for (const name of [...visible].sort((a,b)=>(r.values[b]??-1)-(r.values[a]??-1))) {
        const v=r.values[name];
        const line=metric(name,pct(v));
        line.style.setProperty("--series",palette[name]);
        if (v!=null) draw("circle",{cx:x(i),cy:y(v),r:5,stroke:"white","stroke-width":2,fill:palette[name]},"",cursor);
      }
    }
    const initial=rows.indexOf(selection);
    inspect(initial<0?rows.length-1:initial);
    if (box.scrollWidth>box.clientWidth) box.scrollLeft=x(index)-box.clientWidth/2;
    svg.onpointermove=svg.onpointerdown=e=>{
      const px=(e.clientX-svg.getBoundingClientRect().left)/svg.getScreenCTM().a;
      const i=Math.round((px-x(0))/(width-left-38)*(rows.length-1));
      inspect(Math.max(0,Math.min(rows.length-1,i)));
    };
    svg.setAttribute("tabindex","0");
    svg.onkeydown=e=>{
      if (!["ArrowLeft","ArrowRight"].includes(e.key)) return;
      e.preventDefault();
      inspect(Math.max(0,Math.min(rows.length-1,index+(e.key==="ArrowLeft"?-1:1))));
    };
    table("Alle Umfragewerte der Auswahl",["Datum","Institut",...partyNames],
      [...rows].reverse().map(r=>[date(r.date),institute(r.institute),...partyNames.map(n=>pct(r.values[n]))]));
  }

  function scatter() {
    const kind=choice.value, size=kind==="size", codes=groups[kind];
    const title=choice.selectedOptions[0].textContent;
    const points=towns.points;
    get("chartTitle").textContent="GRÜNE-Zweitstimmen nach "+title;
    get("chartSub").textContent=(demo?"Fiktive Daten · BTW 2025 · ":"Bundestagswahl 2025 · Baden-Württemberg · ")+amount(points.length)+" Gemeinden";
    get("chartSource").textContent=demo?"Fiktive Gemeinden und Gruppen · Landeswert nach gültigen Zweitstimmen gewichtet.":"Gemeindewerte und WK-Markierung: lokaler Export der Bundestagswahl 2025 · Strukturklassen: BBSR · Landeswert: Summe der gültigen Zweitstimmen aus den Wahlbezirken.";
    get("chartHint").textContent="Jeder Punkt ist eine Gemeinde. "+(size?"Einwohnerzahl auf logarithmischer Achse. ":"Die horizontale Streuung innerhalb einer Gruppe dient nur der Lesbarkeit. ")+"Punkt anklicken, um ihn zu markieren.";
    legend("Gemeinden","#42ad8c");
    legend(groupLabel,"#004e43");
    legend("Land "+pct(towns.state,2),"#2277b0");
    if (!size) legend("Gruppenmittel","#b66027");
    const y=axes(35,5), span=width-left-20, step=span/codes.length;
    const logX=n=>left+span*(Math.log10(n)-1.9)/4;
    const group=i=>left+step*(i+.5);
    const groupOf=p=>size?[5000,10000,20000,50000,100000,500000,Infinity].findIndex(n=>p.pop<n):codes.indexOf(p[kind]);
    const describe=i=>size?codes[i]+" Einwohner":towns.labels[kind][codes[i]];
    const stats=codes.map((code,i)=>{
      const part=points.filter(p=>groupOf(p)===i);
      return {code,name:describe(i),count:part.length,pop:part.reduce((a,p)=>a+p.pop,0),
        mean:part.reduce((a,p)=>a+p.share,0)/part.length};
    });
    if (size) {
      for (const n of [100,500,2000,10000,50000,200000,600000])
        label(logX(n),bottom+25,amount(n),n===600000?"end":"middle");
    } else {
      codes.forEach((code,i)=>{
        if (i%2===0) draw("rect",{x:left+step*i,y:top,width:step,height:bottom-top,fill:"#006956",opacity:.035});
        label(group(i),bottom+25,code);
      });
    }
    draw("line",{x1:left,x2:width-20,y1:y(towns.state),y2:y(towns.state),stroke:"#2277b0","stroke-dasharray":"6 5","stroke-width":1.6});
    const marks=new Map();
    for (const p of points) {
      const i=groupOf(p);
      // Stable jitter keeps a municipality in place across redraws.
      const offset=(Number(p.ags)*.61803398875%1-.5)*step*.74;
      const cx=size?logX(p.pop):group(i)+offset, cy=y(p.share);
      const mark=draw("circle",{cx,cy,r:p.local?4.7:3.4,fill:p.local?"#004e43":"#32aa88",
        opacity:p.local?1:.56,stroke:p.local?"#fff":"none","stroke-width":1});
      marks.set(p.ags,{cx,cy,p});
      mark.onpointerenter=()=>inspect(p);
      mark.onclick=()=>{
        const select=get("chartTown");
        select.value=select.value===p.ags?"":p.ags;
        highlight();
      };
    }
    if (!size) stats.forEach((s,i)=>{
      draw("line",{x1:group(i)-step*.38,x2:group(i)+step*.38,y1:y(s.mean),y2:y(s.mean),
        stroke:"#b66027","stroke-width":3,"pointer-events":"none"});
    });
    const ring=draw("circle",{r:8,fill:"none",stroke:"#122a38","stroke-width":2,"pointer-events":"none"});
    function inspect(p) {
      if (!p) {
        detail.replaceChildren(text("small","Landesvergleich"),text("h2",pct(towns.state,2)),text("p","GRÜNE · gültige Zweitstimmen"));
        metric("Gemeinden",amount(points.length));
        metric("Davon "+groupLabel,amount(points.filter(p=>p.local).length));
        detail.append(text("p","Über einen Punkt fahren oder eine Gemeinde auswählen, um ihr Ergebnis zu sehen."));
        return;
      }
      const s=stats[groupOf(p)];
      detail.replaceChildren(text("small","AGS "+p.ags+(p.local?" · "+groupLabel:"")),text("h2",p.name),text("p",s.name));
      metric("Einwohner",amount(p.pop));
      metric("GRÜNE",pct(p.share,2));
      metric("Gruppenmittel",pct(s.mean,2));
      metric("Land",pct(towns.state,2));
    }
    function highlight() {
      const hit=marks.get(get("chartTown").value);
      ring.setAttribute("visibility",hit?"visible":"hidden");
      if (hit) {
        ring.setAttribute("cx",hit.cx);ring.setAttribute("cy",hit.cy);
        box.scrollLeft=hit.cx-box.clientWidth/2;
      }
      inspect(hit?.p);
    }
    highlight();
    svg.onpointerleave=()=>inspect(marks.get(get("chartTown").value)?.p);
    table("Gruppenvergleich · jede Gemeinde zählt gleich",
      [...size?[]:["Code"],size?"Einwohnerklasse":"Bezeichnung","Gemeinden","Einwohner","Ø GRÜNE"],
      stats.map(s=>[...size?[]:[s.code],s.name,amount(s.count),amount(s.pop),pct(s.mean,2)]),true);
  }

  function render() {
    if (get("chartView").hidden || get("chartCard").hidden) return;
    for (const node of [key,svg,detail,get("chartTable")]) node.replaceChildren();
    box.hidden=false;
    exportLabels=[];
    get("chartHint").textContent="";
    get("saveChart").disabled=false;
    width=Math.max(choice.value==="rss"?860:690,box.clientWidth);
    svg.setAttribute("viewBox","0 0 "+width+" "+height);
    svg.setAttribute("width",width);
    svg.setAttribute("height",height);
    svg.onpointerdown=svg.onpointermove=svg.onpointerleave=svg.onkeydown=null;
    svg.removeAttribute("tabindex");
    if (isPoll()) polls(); else scatter();
    svg.setAttribute("aria-label",get("chartTitle").textContent);
  }

  function download() {
    const copy=svg.cloneNode(true);
    copy.querySelector("[data-pointer]")?.remove();
    copy.setAttribute("viewBox","0 -110 "+width+" "+(height+130));
    copy.setAttribute("height",height+130);
    copy.setAttribute("font-family","Arial, sans-serif");
    const bg=draw("rect",{x:0,y:-110,width,height:height+130,fill:"white"},"",copy);
    copy.prepend(bg);
    draw("text",{x:18,y:-80,"font-size":19,"font-weight":700,fill:"#122a38"},get("chartTitle").textContent,copy);
    label(18,-55,get("chartSub").textContent,"start",copy);
    let pos=20;
    for (const [name,color] of exportLabels) {
      draw("circle",{cx:pos,cy:-28,r:5,fill:color},"",copy);
      label(pos+10,-24,name,"start",copy);
      pos+=name.length*7+27;
    }
    label(18,height+4,demo?"DEMO · Fiktive Daten · Keine amtlichen Ergebnisse oder echten Umfragen":isPoll()?"Quelle: wahlrecht.de · Umfragen in zeitlicher Reihenfolge, keine gleichmäßigen Zeitabstände":
      "Gemeindewerte · BTW 2025 · "+(choice.value==="size"?"Einwohnerzahl (logarithmisch)":"Strukturklassen: BBSR"),"start",copy);
    const file=new Blob([new XMLSerializer().serializeToString(copy)],{type:"image/svg+xml;charset=utf-8"});
    const link=text("a","");
    link.download=(demo?"DEMO_":"")+"BW_"+(isPoll()?"Umfragen":"BTW2025_"+choice.value)+".svg";
    link.href=URL.createObjectURL(file);
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }

  get("chartTab").onclick=()=>show(choice.value);
  choice.onchange=()=>show(choice.value);
  get("chartTown").onchange=render;
  get("pollPeriod").onchange=get("pollInstitute").onchange=()=>{selection=null;render();};
  get("saveChart").onclick=download;
  get("chartWide").onclick=()=>{
    const wide=get("chartCard").classList.toggle("wide");
    get("chartWide").setAttribute("aria-pressed",wide);
    get("chartWide").textContent=wide?"Normalansicht":"Großansicht";
    render();
  };
  let lastWidth=0;
  new ResizeObserver(()=>{
    if (box.clientWidth && box.clientWidth!==lastWidth) {
      lastWidth=box.clientWidth;
      render();
    }
  }).observe(box);
  return {show,hide};
})();
