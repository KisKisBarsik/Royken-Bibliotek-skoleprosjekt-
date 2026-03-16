/* ═══════════════════════════════════════════════════════════════
   RØYKEN VGS – DIGITALT BIBLIOTEK
   Hovedmodul  |  app.js

   Håndterer:
   · Navigasjon mellom sider (SPA-ruting)
   · Åpne og lukke modaler
   · Toast-varsler
   · Global lastindikator
   · Bekreftelsesdialog (confirmAction)
   · FAQ-siden
   · Hamburger-meny (mobil)
   · Tastaturnavigasjon (Escape lukker modaler)
   · Initialisering av hele appen ved oppstart
   ═══════════════════════════════════════════════════════════════ */

/* ══════════════════════════════════════════════════════════════
   NAVIGASJON
══════════════════════════════════════════════════════════════ */

/**
 * Navigerer til en navngitt side.
 * Skjuler alle andre sider og viser den valgte.
 *
 * @param {string} pageId - ID på siden uten "page-"-prefiks
 *                          f.eks. "home", "books", "login", "admin"
 */
window.navigate = function (pageId) {
  // Skjul alle sider
  document.querySelectorAll(".page").forEach(p => {
    p.classList.remove("active");
  });

  // Vis valgt side
  const target = document.getElementById(`page-${pageId}`);
  if (target) {
    target.classList.add("active");
  } else {
    // Fallback til forsiden hvis siden ikke finnes
    document.getElementById("page-home")?.classList.add("active");
    return;
  }

  // Oppdater aktiv nav-knapp
  document.querySelectorAll(".nav-btn[data-page]").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.page === pageId);
  });

  // Lukk mobilmeny
  closeMobileMenu();

  // Scroll til toppen
  window.scrollTo({ top: 0, behavior: "smooth" });

  // Sidesspesifikk logikk
  switch (pageId) {
    case "home":
      loadHomeStats();
      loadRecentBooks();
      break;
    case "books":
      loadBooks();
      break;
    case "admin":
      if (!window.currentUser || !window.currentUserData?.isAdmin) {
        toast("Ingen tilgang – kun administratorer", "error");
        navigate("home");
        return;
      }
      loadAdminPanel();
      break;
    case "faq":
      renderFAQ();
      break;
  }
};

/* ══════════════════════════════════════════════════════════════
   MODALER
══════════════════════════════════════════════════════════════ */

/**
 * Åpner en modal.
 * @param {string} modalId - ID på modal-overlay-elementet
 */
window.openModal = function (modalId) {
  const overlay = document.getElementById(modalId);
  if (!overlay) return;

  overlay.classList.add("open");
  document.body.style.overflow = "hidden"; // Hindre scrolling bak modal

  // Fokus på første interaktive element i modalen
  const focusable = overlay.querySelector(
    "input, textarea, select, button:not(.modal-close)"
  );
  setTimeout(() => focusable?.focus(), 100);
};

/**
 * Lukker en modal.
 * @param {string} modalId - ID på modal-overlay-elementet
 */
window.closeModal = function (modalId) {
  const overlay = document.getElementById(modalId);
  if (!overlay) return;

  overlay.classList.remove("open");
  document.body.style.overflow = ""; // Gjenopprett scrolling
};

/** Lukker alle åpne modaler */
function closeAllModals() {
  document.querySelectorAll(".modal-overlay.open").forEach(m => {
    m.classList.remove("open");
  });
  document.body.style.overflow = "";
}

/** Klikk utenfor modal-boksen lukker modalen */
document.addEventListener("click", (e) => {
  if (e.target.classList.contains("modal-overlay")) {
    closeAllModals();
  }
});

/** Escape-tast lukker åpne modaler */
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeAllModals();
});

/* ══════════════════════════════════════════════════════════════
   TOAST-VARSLER
══════════════════════════════════════════════════════════════ */

/**
 * Viser et kort varsel nederst til høyre på skjermen.
 *
 * @param {string} message  - Meldingsteksten
 * @param {"info"|"success"|"error"} type - Varseltype (styrer fargen)
 * @param {number} duration - Varighet i ms (standard: 3500)
 */
window.toast = function (message, type = "info", duration = 3500) {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  el.setAttribute("role", "alert");

  container.appendChild(el);

  // Fjern automatisk etter varighet
  setTimeout(() => {
    el.classList.add("leaving");
    el.addEventListener("animationend", () => el.remove(), { once: true });
  }, duration);
};

/* ══════════════════════════════════════════════════════════════
   GLOBAL LASTINDIKATOR
══════════════════════════════════════════════════════════════ */

let loaderCount = 0; // Teller aktive async-operasjoner

/**
 * Viser eller skjuler den globale lastindikatoren.
 * Støtter nøstede kall – spinnerens vises så lenge én operasjon pågår.
 *
 * @param {boolean} show
 */
window.showLoader = function (show) {
  const el = document.getElementById("global-loader");
  if (!el) return;

  loaderCount = Math.max(0, loaderCount + (show ? 1 : -1));
  el.classList.toggle("visible", loaderCount > 0);
};

/* ══════════════════════════════════════════════════════════════
   BEKREFTELSESDIALOG
══════════════════════════════════════════════════════════════ */

/**
 * Viser en bekreftelsesdialog med egendefinert melding.
 * Kaller callback hvis brukeren bekrefter.
 *
 * @param {string}   message  - Meldingen som vises
 * @param {Function} callback - Kjøres ved bekreftelse
 */
window.confirmAction = function (message, callback) {
  const modal   = document.getElementById("modal-confirm");
  const textEl  = document.getElementById("modal-confirm-text");
  const okBtn   = document.getElementById("modal-confirm-ok");

  if (!modal || !textEl || !okBtn) {
    // Fallback til nettleserens innebygde confirm
    if (confirm(message)) callback();
    return;
  }

  textEl.textContent = message;
  openModal("modal-confirm");

  // Erstatt tidligere event listener
  const newOkBtn = okBtn.cloneNode(true);
  okBtn.parentNode.replaceChild(newOkBtn, okBtn);

  newOkBtn.addEventListener("click", () => {
    closeModal("modal-confirm");
    callback();
  }, { once: true });
};

/* ══════════════════════════════════════════════════════════════
   FAQ-SIDEN
══════════════════════════════════════════════════════════════ */

/** Spørsmål og svar for FAQ-siden */
const FAQ_DATA = [
  {
    q: "Hvordan registrerer jeg meg?",
    a: "Klikk på «Registrer» øverst til høyre. Fyll inn navn, e-postadresse og et passord på minst 6 tegn. Du er klar til å bruke biblioteket med det samme!"
  },
  {
    q: "Hvordan legger jeg til en bok?",
    a: "Du må være innlogget for å legge til bøker. Gå til «Bøker»-siden og klikk på «+ Legg til bok». Fyll inn tittel, forfatter, kategori, en valgfri beskrivelse og skriv din første anmeldelse med en stjernekvalitet."
  },
  {
    q: "Kan jeg anmelde en bok jeg ikke har lagt til selv?",
    a: "Ja! Åpne en bok og klikk «Skriv anmeldelse». Merk at du kun kan skrive én anmeldelse per bok. Sørg for at anmeldelsen er på minst 10 tegn."
  },
  {
    q: "Hva betyr tommelen opp og ned på anmeldelser?",
    a: "Tommel opp (👍) betyr at du synes anmeldelsen er nyttig eller god. Tommel ned (👎) betyr det motsatte. Du kan bare stemme én gang per anmeldelse, men du kan trekke tilbake stemmen ved å klikke igjen."
  },
  {
    q: "Hvordan rapporterer jeg upassende innhold?",
    a: "Under hver anmeldelse finner du en «🚩 Rapporter»-knapp. Klikk på den, velg årsak og legg gjerne til en kommentar. Rapporten sendes til administratorene som vil behandle den."
  },
  {
    q: "Hva skjer med en rapport jeg sender inn?",
    a: "Rapporten blir synlig for administratorene i admin-panelet. De kan velge å slette innholdet, markere rapporten som løst eller avvise den. Du vil ikke motta en direkte tilbakemelding, men innholdet vil bli fjernet dersom det bryter retningslinjene."
  },
  {
    q: "Hvordan søker og filtrerer jeg bøker?",
    a: "På «Bøker»-siden finner du et søkefelt øverst. Skriv inn tittel, forfatter eller emneord. Du kan også filtrere på kategori og sortere etter nyeste, høyest vurdering, tittel eller flest anmeldelser."
  },
  {
    q: "Hvilke kategorier finnes i biblioteket?",
    a: "Biblioteket har følgende kategorier: Skjønnlitteratur, Krim & Thriller, Historisk roman, Fantasy & Science Fiction, Romantikk, Biografi & Memoarer, Fagbøker, Ungdomslitteratur, Barnebøker, Poesi & Drama og Annet."
  },
  {
    q: "Hvem er administrator?",
    a: "Administratorer er lærere eller bibliotekarer ved skolen. De kan se alle rapporter, slette upassende innhold, og administrere brukere. Kontakt skolen hvis du mener noe bør slettes."
  },
  {
    q: "Kan jeg slette en anmeldelse jeg har skrevet?",
    a: "Ja, du kan slette dine egne anmeldelser. Åpne boken, finn anmeldelsen din og klikk «Slett». Vær oppmerksom på at dette ikke kan angres."
  },
  {
    q: "Er opplysningene mine trygge?",
    a: "Vi lagrer kun navn, e-postadresse og aktiviteten din i biblioteket (bøker og anmeldelser). Passordet ditt håndteres sikkert av Firebase Authentication og lagres aldri i klartekst. Vi deler ikke dataene dine med tredjeparter."
  },
  {
    q: "Noe fungerer ikke – hva gjør jeg?",
    a: "Prøv å laste siden på nytt. Sjekk at du er innlogget. Hvis problemet vedvarer, ta kontakt med en administrator eller lærer på skolen."
  }
];

/** Tegner opp FAQ-listen med trekkspill-effekt */
window.renderFAQ = function () {
  const el = document.getElementById("faq-list");
  if (!el) return;

  el.innerHTML = FAQ_DATA.map((item, i) => `
    <div class="faq-item" id="faq-${i}" role="listitem">
      <button
        class="faq-q"
        onclick="toggleFAQ(${i})"
        aria-expanded="false"
        aria-controls="faq-answer-${i}"
      >
        <span>${esc(item.q)}</span>
        <span class="faq-chevron" aria-hidden="true">▼</span>
      </button>
      <div
        class="faq-a"
        id="faq-answer-${i}"
        role="region"
        aria-labelledby="faq-btn-${i}"
      >
        ${esc(item.a)}
      </div>
    </div>`
  ).join("");
};

/**
 * Åpner eller lukker ett FAQ-element.
 * @param {number} index - Indeks i FAQ_DATA
 */
window.toggleFAQ = function (index) {
  const item = document.getElementById(`faq-${index}`);
  if (!item) return;

  const isOpen = item.classList.contains("open");

  // Lukk alle andre
  document.querySelectorAll(".faq-item.open").forEach(i => {
    i.classList.remove("open");
    i.querySelector(".faq-q")?.setAttribute("aria-expanded", "false");
  });

  // Åpne valgt (hvis den ikke allerede var åpen)
  if (!isOpen) {
    item.classList.add("open");
    item.querySelector(".faq-q")?.setAttribute("aria-expanded", "true");
  }
};

/* ══════════════════════════════════════════════════════════════
   HAMBURGER-MENY (MOBIL)
══════════════════════════════════════════════════════════════ */

/** Veksler synlighet av mobilmenyen */
window.toggleMobileMenu = function () {
  const nav = document.getElementById("main-nav");
  const btn = document.getElementById("hamburger-btn");
  if (!nav || !btn) return;

  const isOpen = nav.classList.toggle("mobile-open");
  btn.classList.toggle("open", isOpen);
  btn.setAttribute("aria-expanded", isOpen ? "true" : "false");
};

/** Lukker mobilmenyen */
function closeMobileMenu() {
  const nav = document.getElementById("main-nav");
  const btn = document.getElementById("hamburger-btn");
  if (!nav || !btn) return;

  nav.classList.remove("mobile-open");
  btn.classList.remove("open");
  btn.setAttribute("aria-expanded", "false");
}

/** Lukk mobilmeny ved klikk utenfor */
document.addEventListener("click", (e) => {
  const nav = document.getElementById("main-nav");
  const btn = document.getElementById("hamburger-btn");
  if (!nav || !btn) return;

  if (
    nav.classList.contains("mobile-open") &&
    !nav.contains(e.target) &&
    !btn.contains(e.target)
  ) {
    closeMobileMenu();
  }
});

/* ══════════════════════════════════════════════════════════════
   NETTLESER TILBAKE/FREM-KNAPPER
══════════════════════════════════════════════════════════════ */

/** Enkel hash-basert ruting for nettleserhistorikk */
window.addEventListener("popstate", () => {
  const hash = location.hash.replace("#", "") || "home";
  const validPages = ["home", "books", "login", "register", "faq", "admin"];
  if (validPages.includes(hash)) {
    navigate(hash);
  }
});

/* ══════════════════════════════════════════════════════════════
   INITIALISERING
══════════════════════════════════════════════════════════════ */

document.addEventListener("DOMContentLoaded", () => {

  // Sett startside basert på URL-hash
  const startPage = location.hash.replace("#", "") || "home";
  const validPages = ["home", "books", "login", "register", "faq"];

  if (validPages.includes(startPage)) {
    // Vis riktig side uten å trigge navigate() (auth er ikke klar ennå)
    document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
    document.getElementById(`page-${startPage}`)?.classList.add("active");
  }

  // Last innhold for forsiden
  loadHomeStats();
  loadRecentBooks();

  // Oppdater hash i URL ved navigasjon (for bookmark-støtte)
  const originalNavigate = window.navigate;
  window.navigate = function (pageId) {
    history.pushState(null, "", `#${pageId}`);
    originalNavigate(pageId);
  };

  console.log("📚 Røyken VGS Bibliotek – klar!");
});

/* ══════════════════════════════════════════════════════════════
   GLOBALE HJELPEFUNKSJONER
   (tilgjengelig for alle moduler som ikke importerer direkte)
══════════════════════════════════════════════════════════════ */

/**
 * Escape HTML-tegn – forhindrer XSS.
 * Definert her som backup dersom books.js ikke er lastet ennå.
 */
if (!window.esc) {
  window.esc = function (str) {
    if (str == null) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  };
}

/**
 * Formaterer Firestore Timestamp til norsk datostreng.
 * Backup-definisjon dersom books.js ikke er lastet.
 */
if (!window.formatDate) {
  window.formatDate = function (ts) {
    if (!ts) return "";
    const date = ts.toDate ? ts.toDate() : new Date(ts.seconds * 1000);
    return date.toLocaleDateString("nb-NO", {
      day:   "numeric",
      month: "long",
      year:  "numeric"
    });
  };
}