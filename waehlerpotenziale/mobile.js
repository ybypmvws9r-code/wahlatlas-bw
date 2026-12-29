"use strict";

// Keep one-finger drags in the existing map handlers. Capture both pointers
// during a pinch so a lifted finger cannot accidentally select a stop.
function pinchMap(element, cancelDrag, zoomBy) {
  const fingers = new Map();
  let previous, active = false;
  function track(event) {
    if (event.pointerType !== "touch") return;
    if (event.type === "pointerdown") {
      fingers.set(event.pointerId, event);
      if (fingers.size === 2) {
        active = true;
        cancelDrag();
        for (const id of fingers.keys()) element.setPointerCapture(id);
      }
    }
    if (!fingers.has(event.pointerId)) return;
    if (active) event.stopImmediatePropagation();
    if (event.type === "pointerup" || event.type === "pointercancel") {
      fingers.delete(event.pointerId);
      previous = null;
      if (!fingers.size) active = false;
      return;
    }
    fingers.set(event.pointerId, event);
    if (fingers.size !== 2) return;
    const [a,b] = fingers.values();
    const distance = Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
    const box = element.getBoundingClientRect();
    const x = (a.clientX+b.clientX-box.left-box.right)/2;
    const y = (a.clientY+b.clientY-box.top-box.bottom)/2;
    if (previous && distance > 4) zoomBy(distance/previous.distance,previous,{x,y});
    previous = distance > 4 ? {distance,x,y} : null;
  }
  for (const type of ["pointerdown","pointermove","pointerup","pointercancel"]) {
    element.addEventListener(type, track, true);
  }
  element.addEventListener("click", event => {
    if (active && event.detail) event.stopImmediatePropagation();
  },true);
}

function pinchRegion(map, getView, key, min, max, cancelDrag, drawMap) {
  pinchMap(map,cancelDrag,(factor,from,to)=>{
    const view=getView();
    if (!view) return;
    const before=view[key], after=Math.min(max,Math.max(min,before*factor));
    const pixels=map.getScreenCTM().a;
    view.x+=(from.x/before-to.x/after)/(.66*pixels);
    view.y-=(from.y/before-to.y/after)/pixels;
    view[key]=after;
    drawMap();
  });
}

document.addEventListener("DOMContentLoaded", () => {
  const phone=matchMedia("(max-width:760px)");
  const tabs=document.querySelector(".intro nav");
  const items=[
    ["Cockpit","M3 19a10 10 0 1 1 18 0H3Z M12 15l5-6 M5 13h2 M12 5v2"],
    ["Tabelle","M3 4h18v16H3z M3 9h18 M3 14h18 M10 9v11"],
    ["Vergleich","M3 3v18h18 M6 15l5-6 4 3 6-8"],
  ];
  [...tabs.children].forEach((tab,i)=>{
    const [label,path]=items[i], title=tab.textContent;
    tab.setAttribute("aria-label",title.includes(label)?title:label+" · "+title);
    tab.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>';
    tab.append(text("span",title),text("small",label));
    tab.addEventListener("click",()=>{if (phone.matches) window.scrollTo(0,0);});
  });

  for (const [view,name] of [["reportView","Wahlkreise & Filter"]]) {
    const filters=$(view).querySelector(".filters");
    const toggle=text("button",name);
    filters.id=view+"Filters";
    toggle.className="filterButton";
    toggle.id=view+"Toggle";
    toggle.setAttribute("aria-controls",filters.id);
    toggle.setAttribute("aria-expanded","false");
    toggle.onclick=()=>toggle.setAttribute("aria-expanded",toggle.getAttribute("aria-expanded")!=="true");
    filters.before(toggle);
  }
});
