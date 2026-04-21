/* ======================================================================
   APP.JS — Spese di Famiglia (versione PWA mobile-first)
   ----------------------------------------------------------------------
   Sezioni:
    1) Configurazione
    2) Dati e persistenza (localStorage)
    3) Calcoli
    4) Rendering: riepilogo, grafico, filtri, lista, calendario, stats
    5) Navigazione tra tab (bottom nav)
    6) Modale (apri/chiudi/salva)
    7) Azioni sulle singole spese (event delegation)
    8) Opzioni (tema, esporta, importa, azzera)
    9) Toast (messaggi temporanei)
   10) Service Worker (registrazione + stato offline)
   11) Avvio
   ====================================================================== */


/* ========================== 1) CONFIGURAZIONE ======================= */
const CATEGORIE = {
  bollette:    { nome: "Bollette",          icona: "zap" },
  abbonamenti: { nome: "Abbonamenti",       icona: "repeat" },
  casa:        { nome: "Casa",              icona: "home" },
  spesa:       { nome: "Spesa e trasporti", icona: "shopping-cart" },
  medico:      { nome: "Spese mediche",     icona: "stethoscope" }
};

const CHIAVE_STORAGE = "spese-famiglia-v1";
const CHIAVE_TEMA    = "spese-famiglia-tema";

let filtroAttivo = "tutte";
let paginaAttiva = "home";


/* ============================ 2) DATI =============================== */
function datiEsempio() {
  const oggi = new Date();
  const giorno = (offset) => {
    const d = new Date(oggi);
    d.setDate(d.getDate() + offset);
    return d.toISOString().slice(0, 10);
  };
  return [
    { id: 1,  nome: "Bolletta Enel",      importo:  85.00, categoria: "bollette",    frequenza: "mensile",     scadenza: giorno(5)   },
    { id: 2,  nome: "Netflix",            importo:  17.99, categoria: "abbonamenti", frequenza: "mensile",     scadenza: giorno(12)  },
    { id: 3,  nome: "Mutuo casa",         importo: 650.00, categoria: "casa",        frequenza: "mensile",     scadenza: giorno(2)   },
    { id: 4,  nome: "Spotify Family",     importo:  17.99, categoria: "abbonamenti", frequenza: "mensile",     scadenza: giorno(20)  },
    { id: 5,  nome: "Internet Fastweb",   importo:  29.95, categoria: "bollette",    frequenza: "mensile",     scadenza: giorno(8)   },
    { id: 6,  nome: "Spesa Esselunga",    importo: 120.00, categoria: "spesa",       frequenza: "settimanale", scadenza: giorno(3)   },
    { id: 7,  nome: "Palestra",           importo:  45.00, categoria: "abbonamenti", frequenza: "mensile",     scadenza: giorno(15)  },
    { id: 8,  nome: "Assicurazione auto", importo: 420.00, categoria: "casa",        frequenza: "annuale",     scadenza: giorno(60)  },
    { id: 9,  nome: "Visita dentistica",  importo: 200.00, categoria: "medico",      frequenza: "annuale",     scadenza: giorno(90)  },
    { id: 10, nome: "Bollo auto",         importo: 180.00, categoria: "casa",        frequenza: "annuale",     scadenza: giorno(150) }
  ];
}

function caricaSpese() {
  const salvate = localStorage.getItem(CHIAVE_STORAGE);
  if (salvate) return JSON.parse(salvate);
  const iniziali = datiEsempio();
  salvaSpese(iniziali);
  return iniziali;
}

function salvaSpese(lista) {
  localStorage.setItem(CHIAVE_STORAGE, JSON.stringify(lista));
}


/* ============================ 3) CALCOLI ============================ */
function costoMensile(s) {
  switch (s.frequenza) {
    case "settimanale": return s.importo * 4.33;
    case "mensile":     return s.importo;
    case "annuale":     return s.importo / 12;
  }
}

function formatoEuro(n) {
  return new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(n);
}

function giorniMancanti(isoDate) {
  const oggi = new Date(); oggi.setHours(0, 0, 0, 0);
  const d = new Date(isoDate); d.setHours(0, 0, 0, 0);
  return Math.round((d - oggi) / 86400000);
}

function statoScadenza(isoDate) {
  const g = giorniMancanti(isoDate);
  if (g < 0)   return { testo: `${-g} g in ritardo`, classe: "urgente" };
  if (g === 0) return { testo: "Oggi",               classe: "urgente" };
  if (g <= 7)  return { testo: `Fra ${g} g`,         classe: "attenzione" };
  return { testo: `Fra ${g} g`, classe: "ok" };
}


/* ============================ 4) RENDERING ========================== */

function renderRiepilogo(spese) {
  const totMensile = spese.reduce((s, x) => s + costoMensile(x), 0);
  $("#totale-mensile").textContent  = formatoEuro(totMensile);
  $("#totale-annuale").textContent  = formatoEuro(totMensile * 12) + " all'anno";
  $("#numero-spese").textContent    = spese.length;
  $("#media-giornaliera").textContent = formatoEuro(totMensile / 30);

  const future = [...spese]
    .filter(s => giorniMancanti(s.scadenza) >= 0)
    .sort((a, b) => giorniMancanti(a.scadenza) - giorniMancanti(b.scadenza));

  if (future.length === 0) {
    $("#prossima-nome").textContent = "—";
    $("#prossima-data").textContent = "nessuna";
  } else {
    const p = future[0];
    const dataF = new Date(p.scadenza).toLocaleDateString("it-IT", { day: "numeric", month: "short" });
    $("#prossima-nome").textContent = p.nome;
    $("#prossima-data").textContent = `${dataF} · ${formatoEuro(p.importo)}`;
  }
}

function renderGrafico(spese) {
  const contenitore = $("#grafico-barre");
  contenitore.innerHTML = "";

  const perCat = {};
  for (const c of Object.keys(CATEGORIE)) perCat[c] = 0;
  for (const s of spese) perCat[s.categoria] += costoMensile(s);

  const totale = Object.values(perCat).reduce((a, b) => a + b, 0);
  if (totale === 0) {
    contenitore.innerHTML = '<p style="color:var(--testo-muto);font-size:13px;">Nessun dato.</p>';
    return;
  }

  const voci = Object.entries(perCat).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);

  for (const [cat, valore] of voci) {
    const percento = (valore / totale) * 100;
    const div = document.createElement("div");
    div.className = "barra-categoria";
    div.innerHTML = `
      <div class="barra-intestazione">
        <span class="sinistra">
          <i data-lucide="${CATEGORIE[cat].icona}"></i>
          <strong>${CATEGORIE[cat].nome}</strong>
        </span>
        <span>${formatoEuro(valore)} · ${percento.toFixed(0)}%</span>
      </div>
      <div class="barra-sfondo">
        <div class="barra-riempimento" style="width:${percento}%"></div>
      </div>`;
    contenitore.appendChild(div);
  }
}

function renderTopSpese(spese) {
  const el = $("#top-spese");
  if (!el) return;
  el.innerHTML = "";
  const top = [...spese].sort((a, b) => costoMensile(b) - costoMensile(a)).slice(0, 5);
  if (top.length === 0) {
    el.innerHTML = '<p style="color:var(--testo-muto);font-size:13px;">Nessun dato.</p>';
    return;
  }
  for (const s of top) {
    const cat = CATEGORIE[s.categoria];
    const riga = document.createElement("div");
    riga.style.cssText = "display:flex;align-items:center;gap:12px;padding:8px 0;border-bottom:1px solid var(--bordo);";
    riga.innerHTML = `
      <div style="width:32px;height:32px;border-radius:8px;background:var(--viola-chiaro);color:var(--viola);display:flex;align-items:center;justify-content:center;">
        <i data-lucide="${cat.icona}"></i>
      </div>
      <div style="flex:1;">
        <div style="font-weight:600;font-size:14px;">${s.nome}</div>
        <div style="font-size:12px;color:var(--testo-muto);">${cat.nome}</div>
      </div>
      <div style="font-weight:700;">${formatoEuro(costoMensile(s))}<span style="display:block;font-size:11px;color:var(--testo-muto);font-weight:500;text-align:right;">al mese</span></div>
    `;
    el.appendChild(riga);
  }
  // Ultima riga senza bordo
  if (el.lastChild) el.lastChild.style.borderBottom = "none";
}

function renderFiltri(spese) {
  const el = $("#filtri");
  el.innerHTML = "";
  const categorieUsate = ["tutte", ...new Set(spese.map(s => s.categoria))];
  for (const c of categorieUsate) {
    const chip = document.createElement("button");
    chip.className = "chip" + (c === filtroAttivo ? " attiva" : "");
    chip.innerHTML = c === "tutte"
      ? `<i data-lucide="list"></i> Tutte`
      : `<i data-lucide="${CATEGORIE[c].icona}"></i> ${CATEGORIE[c].nome}`;
    chip.onclick = () => { filtroAttivo = c; renderTutto(); };
    el.appendChild(chip);
  }
}

function crearigaSpesa(s) {
  const stato = statoScadenza(s.scadenza);
  const cat = CATEGORIE[s.categoria];
  const data = new Date(s.scadenza).toLocaleDateString("it-IT", { day: "numeric", month: "short" });

  const riga = document.createElement("article");
  riga.className = "spesa";
  riga.dataset.id = s.id;
  riga.innerHTML = `
    <div class="icona-categoria"><i data-lucide="${cat.icona}"></i></div>
    <div class="info-spesa">
      <div class="nome">
        ${s.nome}
        <span class="badge-scadenza ${stato.classe}">${stato.testo}</span>
      </div>
      <div class="meta">${cat.nome} · ${data}</div>
    </div>
    <div class="importo">
      ${formatoEuro(s.importo)}
      <span class="frequenza">${s.frequenza}</span>
    </div>
    <div class="azioni-spesa">
      <button data-azione="paga"     data-id="${s.id}"><i data-lucide="check"></i> Pagata</button>
      <button data-azione="modifica" data-id="${s.id}"><i data-lucide="pencil"></i> Modifica</button>
      <button data-azione="elimina"  data-id="${s.id}"><i data-lucide="trash-2"></i> Elimina</button>
    </div>`;
  return riga;
}

function renderLista(spese) {
  const el = $("#lista-spese");
  el.innerHTML = "";

  let visibili = filtroAttivo === "tutte" ? spese : spese.filter(s => s.categoria === filtroAttivo);
  visibili = [...visibili].sort((a, b) => giorniMancanti(a.scadenza) - giorniMancanti(b.scadenza));

  if (visibili.length === 0) {
    el.innerHTML = `<div class="vuoto"><i data-lucide="inbox"></i><div>Nessuna spesa in questa categoria.</div></div>`;
    return;
  }
  for (const s of visibili) el.appendChild(crearigaSpesa(s));
}

function renderCalendario(spese) {
  const el = $("#lista-calendario");
  if (!el) return;
  el.innerHTML = "";

  const ordinate = [...spese].sort((a, b) => giorniMancanti(a.scadenza) - giorniMancanti(b.scadenza));
  if (ordinate.length === 0) {
    el.innerHTML = `<div class="vuoto"><i data-lucide="calendar-x"></i><div>Nessuna scadenza in programma.</div></div>`;
    return;
  }
  for (const s of ordinate) el.appendChild(crearigaSpesa(s));
}

function renderTutto() {
  const spese = caricaSpese();
  renderRiepilogo(spese);
  renderGrafico(spese);
  renderTopSpese(spese);
  renderFiltri(spese);
  renderLista(spese);
  renderCalendario(spese);
  if (window.lucide) lucide.createIcons();
}


/* ============================ 5) NAVIGAZIONE ======================== */
function cambiaPagina(nome) {
  paginaAttiva = nome;
  document.querySelectorAll(".pagina").forEach(p => {
    p.classList.toggle("nascosta", p.dataset.pagina !== nome);
  });
  document.querySelectorAll(".voce-nav").forEach(v => {
    v.classList.toggle("attiva", v.dataset.pagina === nome);
  });
  // Scroll in alto al cambio pagina
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.getElementById("bottom-nav").addEventListener("click", (e) => {
  const btn = e.target.closest(".voce-nav");
  if (btn) cambiaPagina(btn.dataset.pagina);
});


/* ============================ 6) MODALE ============================= */
const modale = document.getElementById("modale");
const form   = document.getElementById("form-spesa");

function apriModale(esistente = null) {
  $("#errore-form").style.display = "none";
  if (esistente) {
    $("#titolo-modale").textContent = "Modifica spesa";
    $("#campo-id").value        = esistente.id;
    $("#campo-nome").value      = esistente.nome;
    $("#campo-importo").value   = esistente.importo;
    $("#campo-categoria").value = esistente.categoria;
    $("#campo-frequenza").value = esistente.frequenza;
    $("#campo-scadenza").value  = esistente.scadenza;
  } else {
    $("#titolo-modale").textContent = "Nuova spesa";
    form.reset();
    $("#campo-id").value = "";
    $("#campo-scadenza").value = new Date().toISOString().slice(0, 10);
  }
  modale.classList.add("aperta");
  modale.setAttribute("aria-hidden", "false");
}

function chiudiModale() {
  modale.classList.remove("aperta");
  modale.setAttribute("aria-hidden", "true");
}

document.getElementById("btn-aggiungi").onclick = () => apriModale();
document.getElementById("btn-annulla").onclick  = chiudiModale;
modale.addEventListener("click", (e) => { if (e.target === modale) chiudiModale(); });

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const id = $("#campo-id").value;
  const spese = caricaSpese();
  const nuova = {
    id: id ? Number(id) : Date.now(),
    nome:      $("#campo-nome").value.trim(),
    importo:   parseFloat($("#campo-importo").value),
    categoria: $("#campo-categoria").value,
    frequenza: $("#campo-frequenza").value,
    scadenza:  $("#campo-scadenza").value
  };
  if (!nuova.nome || isNaN(nuova.importo) || nuova.importo <= 0) {
    $("#errore-form").style.display = "block";
    return;
  }
  const aggiornate = id
    ? spese.map(s => s.id === Number(id) ? nuova : s)
    : [...spese, nuova];
  salvaSpese(aggiornate);
  chiudiModale();
  renderTutto();
  toast(id ? "Spesa aggiornata" : "Spesa aggiunta");
});


/* ============================ 7) AZIONI SULLE SPESE ================= */
// Toccare una spesa la "apre" mostrando le azioni
document.addEventListener("click", (e) => {
  const rigaSpesa = e.target.closest(".spesa");
  const bottone = e.target.closest("button[data-azione]");

  // Se ha cliccato un bottone azione, non toggliamo l'apertura
  if (bottone) {
    const azione = bottone.dataset.azione;
    const id = Number(bottone.dataset.id);
    const spese = caricaSpese();
    const target = spese.find(s => s.id === id);
    if (!target) return;

    if (azione === "modifica") apriModale(target);
    else if (azione === "elimina") {
      if (confirm(`Eliminare "${target.nome}"?`)) {
        salvaSpese(spese.filter(s => s.id !== id));
        renderTutto();
        toast("Spesa eliminata");
      }
    }
    else if (azione === "paga") {
      const d = new Date(target.scadenza);
      if (target.frequenza === "settimanale") d.setDate(d.getDate() + 7);
      if (target.frequenza === "mensile")     d.setMonth(d.getMonth() + 1);
      if (target.frequenza === "annuale")     d.setFullYear(d.getFullYear() + 1);
      target.scadenza = d.toISOString().slice(0, 10);
      salvaSpese(spese.map(s => s.id === id ? target : s));
      renderTutto();
      toast("Prossima scadenza aggiornata");
    }
    return;
  }

  if (rigaSpesa) {
    // chiudi le altre aperte, poi toggle questa
    document.querySelectorAll(".spesa.aperta").forEach(r => {
      if (r !== rigaSpesa) r.classList.remove("aperta");
    });
    rigaSpesa.classList.toggle("aperta");
  } else {
    // click fuori: chiudi tutte
    document.querySelectorAll(".spesa.aperta").forEach(r => r.classList.remove("aperta"));
  }
});


/* ============================ 8) OPZIONI ============================ */

// Toggle tema (usato sia dal pulsante in header che dalla voce "Tema")
const btnTema = document.getElementById("btn-tema");
const iconaTema = document.getElementById("icona-tema");
const testoTemaAttuale = document.getElementById("testo-tema-attuale");

function applicaTema(nuovo) {
  document.documentElement.setAttribute("data-tema", nuovo);
  localStorage.setItem(CHIAVE_TEMA, nuovo);
  iconaTema.setAttribute("data-lucide", nuovo === "scuro" ? "sun" : "moon");
  if (testoTemaAttuale) testoTemaAttuale.textContent = nuovo === "scuro" ? "Scuro" : "Chiaro";
  if (window.lucide) lucide.createIcons();
}

function alternaTema() {
  const attuale = document.documentElement.getAttribute("data-tema") || "chiaro";
  applicaTema(attuale === "chiaro" ? "scuro" : "chiaro");
}

btnTema.addEventListener("click", alternaTema);
document.getElementById("opt-tema").addEventListener("click", alternaTema);

// Esporta come JSON
document.getElementById("opt-esporta").addEventListener("click", () => {
  const spese = caricaSpese();
  const blob = new Blob([JSON.stringify(spese, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const dataOggi = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `spese-famiglia-${dataOggi}.json`;
  a.click();
  URL.revokeObjectURL(url);
  toast("Backup scaricato");
});

// Importa da JSON
document.getElementById("opt-importa").addEventListener("click", () => {
  document.getElementById("file-importa").click();
});
document.getElementById("file-importa").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const dati = JSON.parse(ev.target.result);
      if (!Array.isArray(dati)) throw new Error("Formato non valido");
      salvaSpese(dati);
      renderTutto();
      toast("Dati importati");
    } catch (err) {
      alert("File non valido: " + err.message);
    }
  };
  reader.readAsText(file);
});

// Azzera tutto
document.getElementById("opt-azzera").addEventListener("click", () => {
  if (confirm("Vuoi davvero cancellare TUTTE le spese? L'azione non è reversibile.")) {
    localStorage.removeItem(CHIAVE_STORAGE);
    renderTutto();
    toast("Dati azzerati");
  }
});


/* ============================ 9) TOAST ============================== */
function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("visibile");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("visibile"), 2000);
}


/* ============================ 10) SERVICE WORKER =================== */
function aggiornaStatoOffline() {
  const el = document.getElementById("stato-offline");
  if (!el) return;
  if (!("serviceWorker" in navigator)) {
    el.textContent = "Offline: non supportato dal browser";
    return;
  }
  navigator.serviceWorker.getRegistration().then(reg => {
    if (reg && reg.active) el.textContent = "Offline: pronto ✓";
    else el.textContent = "Offline: non attivo";
  });
}

if ("serviceWorker" in navigator) {
  // Registriamo dopo il load per non rallentare la prima visualizzazione
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("sw.js")
      .then(() => aggiornaStatoOffline())
      .catch(err => console.warn("SW registrazione fallita:", err));
  });
}


/* ============================ 11) AVVIO ============================ */
// Mini-helper per scrivere meno $("#id") invece di document.getElementById
function $(sel) { return document.querySelector(sel); }

// Topbar: aggiungi bordo quando si scorre in basso
window.addEventListener("scroll", () => {
  document.querySelector(".topbar").classList.toggle("scroll", window.scrollY > 4);
}, { passive: true });

// Prima chiamata dopo che il DOM è caricato
document.addEventListener("DOMContentLoaded", () => {
  applicaTema(document.documentElement.getAttribute("data-tema") || "chiaro");
  renderTutto();
  aggiornaStatoOffline();
});
