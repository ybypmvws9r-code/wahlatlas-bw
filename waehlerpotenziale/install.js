"use strict";

(() => {
  const button = document.getElementById("installInfo");
  if (!button || !document.body.classList.contains("demo")) return;
  const dialog = document.createElement("dialog");
  dialog.id = "appHelp";
  dialog.setAttribute("aria-labelledby","appTitle");
  dialog.innerHTML = `
    <form method="dialog"><button aria-label="Schließen">×</button></form>
    <h2 id="appTitle">Wählerpotenziale als App</h2>
    <p id="offlineStatus" role="status">Offline-Daten werden vorbereitet …</p>
    <p>Öffne die Demo auf dem Gerät, auf dem du sie verwenden möchtest.</p>
    <p><b>iPhone und iPad</b><br>In Safari über „Teilen“ → „Zum Home-Bildschirm“ hinzufügen und gegebenenfalls „Als Web-App öffnen“ aktivieren.</p>
    <p><b>Android und Desktop</b><br>Im Browsermenü „App installieren“ oder „Zum Startbildschirm hinzufügen“ wählen, sofern angeboten.</p>
    <p>Die App nach dem Hinzufügen einmal mit erreichbarem Server öffnen. Fortschritt und Team bleiben in diesem Browser oder der installierten App. Löschen der Websitedaten kann den Stand entfernen.</p>
    <button id="nativeInstall" hidden>App installieren</button>`;
  document.body.append(dialog);
  const status = dialog.querySelector("#offlineStatus");
  const install = dialog.querySelector("#nativeInstall");
  let prompt, ready = false, update = false;
  function showState() {
    if (ready) {
      status.textContent = update ? "Update bereit. Alle Fenster der Demo schließen und neu öffnen." :
        "Die fiktiven Daten aller fünf Ansichten sind offline verfügbar.";
    }
    const standalone = navigator.standalone || matchMedia("(display-mode: standalone)").matches;
    button.textContent = update ? "Update bereit" : !navigator.onLine && ready ? "Offline · bereit" :
      standalone ? "App-Status" : "App installieren";
    install.hidden = !prompt || standalone;
  }
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    prompt = event;
    showState();
  });
  install.onclick = async () => {
    if (!prompt) return;
    const event = prompt;
    prompt = null;
    showState();
    await event.prompt();
  };
  window.addEventListener("appinstalled", () => {prompt = null; showState(); dialog.close();});
  button.onclick = () => {showState(); dialog.showModal();};
  for (const type of ["online","offline"]) window.addEventListener(type,showState);
  showState();

  if (!isSecureContext || !("serviceWorker" in navigator)) {
    status.textContent = "Offline-Betrieb benötigt HTTPS oder localhost und einen unterstützten Browser.";
    return;
  }
  const failed = () => {
    if (!ready) status.textContent = "Offline-Speicherung fehlgeschlagen. Verbindung und Speicher prüfen, dann neu laden.";
  };
  navigator.serviceWorker.register("./demo-worker.js", {updateViaCache:"none"}).then(reg => {
    const check = () => {
      if (reg.active?.state === "activated") {ready = true; showState();}
    };
    check();
    navigator.serviceWorker.addEventListener("controllerchange", check);
    const observe = () => {
      const worker = reg.installing;
      if (!worker) return;
      worker.addEventListener("statechange", () => {
        check(); if (worker.state === "redundant") failed();
        if (worker.state === "installed" && reg.active) {
          update = true;
          showState();
        }
      });
    };
    update = !!reg.waiting;
    reg.addEventListener("updatefound",observe);
    observe();
  }).catch(failed);

})();
