/* ═══════════════════════════════════════════════════════════════
   RØYKEN VGS – DIGITALT BIBLIOTEK
   Bokhåndtering  |  books.js

   Håndterer:
   · Laste og vise alle bøker (med søk, filter og sortering)
   · Vise nyeste bøker på forsiden
   · Bokdetalj-side med anmeldelser
   · Legge til ny bok (inkl. første anmeldelse)
   · Slette bok (admin)
   · Stjernevurdering-input
   ═══════════════════════════════════════════════════════════════ */

import { db } from "./firebase-config.js";

import {
  collection,
  doc,
  addDoc,
  getDoc,
  getDocs,
  deleteDoc,
  updateDoc,
  query,
  orderBy,
  where,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

/* ── MODUL-TILSTAND ──────────────────────────────────────────── */
let allBooks      = [];   // Cache av alle bøker
let addBookRating = 0;    // Valgt stjerneverdi i «Legg til bok»-modal
window.currentBookId = null; // Hvilken bok som vises i detalj-siden

/* ══════════════════════════════════════════════════════════════
   FORSIDE – STATISTIKK OG NYESTE BØKER
══════════════════════════════════════════════════════════════ */

/** Laster statistikk (antall bøker, anmeldelser, brukere) til forsiden */
window.loadHomeStats = async function () {
  const el = document.getElementById("home-stats");
  if (!el) return;

  try {
    const [bSnap, rSnap, uSnap] = await Promise.all([
      getDocs(collection(db, "books")),
      getDocs(collection(db, "reviews")),
      getDocs(collection(db, "users"))
    ]);

    el.innerHTML = `
      <div class="stat-card">
        <div class="stat-num">${bSnap.size}</div>
        <div class="stat-label">Bøker</div>
      </div>
      <div class="stat-card">
        <div class="stat-num">${rSnap.size}</div>
        <div class="stat-label">Anmeldelser</div>
      </div>
      <div class="stat-card">
        <div class="stat-num">${uSnap.size}</div>
        <div class="stat-label">Lesere</div>
      </div>`;
  } catch {
    el.innerHTML = "";
  }
};

/** Laster de 6 nyeste bøkene til forsiden */
window.loadRecentBooks = async function () {
  const el = document.getElementById("recent-books");
  if (!el) return;

  el.innerHTML = '<div class="spinner"></div>';

  try {
    const q    = query(collection(db, "books"), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    const books = snap.docs.slice(0, 6).map(d => ({ id: d.id, ...d.data() }));

    if (books.length === 0) {
      el.innerHTML = `
        <div class="empty-state">
          <span class="empty-icon">📭</span>
          <p>Ingen bøker ennå – bli den første til å legge inn en!</p>
        </div>`;
      return;
    }

    el.innerHTML = books.map(bookCardHTML).join("");
  } catch {
    el.innerHTML = '<p class="text-muted">Kunne ikke laste bøker.</p>';
  }
};

/* ══════════════════════════════════════════════════════════════
   BØKERSIDEN – LISTE, SØK OG FILTER
══════════════════════════════════════════════════════════════ */

/** Laster alle bøker og oppdaterer bøkersiden */
window.loadBooks = async function () {
  const el = document.getElementById("books-list");
  if (!el) return;

  // Vis/skjul «Legg til bok»-knapp
  const addBtn = document.getElementById("add-book-btn");
  if (addBtn) addBtn.style.display = window.currentUser ? "" : "none";

  el.innerHTML = '<div class="spinner"></div>';

  try {
    const q    = query(collection(db, "books"), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    allBooks   = snap.docs.map(d => ({ id: d.id, ...d.data() }));

    populateCategoryFilter();
    renderBooks(allBooks);
  } catch {
    el.innerHTML = '<p class="text-muted">Kunne ikke laste bøker.</p>';
  }
};

/** Fyller kategori-filteret med unike kategorier fra bøkene */
function populateCategoryFilter() {
  const sel = document.getElementById("filter-category");
  if (!sel) return;

  // Behold «Alle kategorier»-valget
  while (sel.options.length > 1) sel.remove(1);

  const cats = [...new Set(allBooks.map(b => b.category).filter(Boolean))].sort();
  cats.forEach(c => {
    const opt   = document.createElement("option");
    opt.value   = c;
    opt.textContent = c;
    sel.appendChild(opt);
  });
}

/** Filtrerer og sorterer bøkene basert på søkefeltet og filtrene */
window.filterBooks = function () {
  const q    = (document.getElementById("search-input")?.value || "").toLowerCase();
  const cat  = document.getElementById("filter-category")?.value || "";
  const sort = document.getElementById("filter-sort")?.value || "newest";

  let filtered = allBooks.filter(b => {
    const matchQ   = !q   || b.title?.toLowerCase().includes(q)
                          || b.author?.toLowerCase().includes(q)
                          || b.description?.toLowerCase().includes(q);
    const matchCat = !cat || b.category === cat;
    return matchQ && matchCat;
  });

  // Sortering
  if (sort === "rating") {
    filtered.sort((a, b) => (b.avgRating || 0) - (a.avgRating || 0));
  } else if (sort === "title") {
    filtered.sort((a, b) =>
      (a.title || "").localeCompare(b.title || "", "no", { sensitivity: "base" })
    );
  } else if (sort === "reviews") {
    filtered.sort((a, b) => (b.reviewCount || 0) - (a.reviewCount || 0));
  } else {
    // newest
    filtered.sort((a, b) =>
      (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)
    );
  }

  renderBooks(filtered);
};

/** Tegner opp bokgrid med de filtrerte bøkene */
function renderBooks(books) {
  const el    = document.getElementById("books-list");
  const count = document.getElementById("books-count");
  if (!el) return;

  if (count) {
    count.textContent = books.length === allBooks.length
      ? `${books.length} bøker totalt`
      : `Viser ${books.length} av ${allBooks.length} bøker`;
  }

  if (books.length === 0) {
    el.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">🔍</span>
        <p>Ingen bøker matchet søket ditt.</p>
      </div>`;
    return;
  }

  el.innerHTML = books.map(bookCardHTML).join("");
}

/* ══════════════════════════════════════════════════════════════
   BOK-KORT HTML
══════════════════════════════════════════════════════════════ */

/** Returnerer HTML for ett bokkort */
function bookCardHTML(b) {
  const avg     = b.avgRating || 0;
  const count   = b.reviewCount || 0;
  const addedBy = b.addedByName || "ukjent";

  return `
    <article class="book-card" onclick="openBook('${b.id}')"
      role="button" tabindex="0" aria-label="Åpne bok: ${esc(b.title)}"
      onkeydown="if(event.key==='Enter') openBook('${b.id}')">
      <div class="book-spine"></div>
      <div class="book-body">
        ${b.category
          ? `<span class="book-category">${esc(b.category)}</span>`
          : ""}
        <div class="book-title">${esc(b.title)}</div>
        <div class="book-author">${esc(b.author)}</div>
        <div class="book-meta">
          <span class="stars stars-sm" aria-label="${avg.toFixed(1)} av 5 stjerner">
            ${starsHTML(avg)}
          </span>
          <span class="rating-count">(${count} anmeldelse${count !== 1 ? "r" : ""})</span>
          <span class="added-by">av ${esc(addedBy)}</span>
        </div>
      </div>
    </article>`;
}

/* ══════════════════════════════════════════════════════════════
   BOK-DETALJ SIDE
══════════════════════════════════════════════════════════════ */

/** Åpner detalj-siden for en enkelt bok */
window.openBook = async function (id) {
  window.currentBookId = id;
  navigate("book-detail");

  const el = document.getElementById("book-detail-content");
  el.innerHTML = '<div class="spinner"></div>';

  try {
    // Hent bok og anmeldelser parallelt
    const [bDoc, rSnap] = await Promise.all([
      getDoc(doc(db, "books", id)),
      getDocs(query(
        collection(db, "reviews"),
        where("bookId", "==", id),
        orderBy("createdAt", "desc")
      ))
    ]);

    if (!bDoc.exists()) {
      el.innerHTML = '<p class="text-muted">Boken ble ikke funnet.</p>';
      return;
    }

    const book    = { id: bDoc.id, ...bDoc.data() };
    const reviews = rSnap.docs.map(d => ({ id: d.id, ...d.data() }));

    renderBookDetail(book, reviews);
  } catch (err) {
    el.innerHTML = '<p class="text-muted">Feil ved lasting av bok.</p>';
  }
};

/** Tegner opp hele bokdetalj-siden */
function renderBookDetail(book, reviews) {
  const el      = document.getElementById("book-detail-content");
  const isAdmin = window.currentUserData?.isAdmin;

  // Har innlogget bruker allerede anmeldt denne boken?
  const hasReviewed = window.currentUser
    && reviews.some(r => r.userId === window.currentUser.uid);

  const avg   = book.avgRating || 0;
  const count = book.reviewCount || 0;

  el.innerHTML = `
    <!-- Bokinfo-kort -->
    <div class="card" style="margin-bottom: 1.75rem;">
      <div class="book-detail-header">

        <div class="book-cover" aria-hidden="true">📖</div>

        <div class="book-info-detail">
          ${book.category
            ? `<span class="book-category">${esc(book.category)}</span>`
            : ""}
          <h2>${esc(book.title)}</h2>
          <p class="book-author-lg">av ${esc(book.author)}</p>

          <div class="meta-row">
            <span class="stars" aria-label="${avg.toFixed(1)} av 5 stjerner">
              ${starsHTML(avg)}
            </span>
            <span style="font-size:0.85rem; color:var(--muted)">
              ${avg.toFixed(1)} / 5
              &nbsp;·&nbsp;
              ${count} anmeldelse${count !== 1 ? "r" : ""}
            </span>
            ${book.isbn
              ? `<span style="font-size:0.78rem; color:var(--muted)">
                   ISBN: ${esc(book.isbn)}
                 </span>`
              : ""}
          </div>

          ${book.description
            ? `<p class="book-description">${esc(book.description)}</p>`
            : ""}

          <p class="book-added-by">
            Lagt til av <strong>${esc(book.addedByName || "ukjent")}</strong>
            ${book.createdAt ? " · " + formatDate(book.createdAt) : ""}
          </p>

          ${isAdmin
            ? `<div style="margin-top:1rem;">
                 <button class="btn btn-danger btn-sm"
                   onclick="confirmDeleteBook('${book.id}')">
                   🗑 Slett bok
                 </button>
               </div>`
            : ""}
        </div>
      </div>
    </div>

    <!-- Anmeldelser -->
    <div class="section-head">
      <h3 class="section-title">Anmeldelser</h3>
      ${window.currentUser && !hasReviewed
        ? `<button class="btn btn-primary btn-sm"
             onclick="openAddReview()">
             ✍️ Skriv anmeldelse
           </button>`
        : ""}
      ${!window.currentUser
        ? `<button class="btn btn-secondary btn-sm"
             onclick="navigate('login')">
             Logg inn for å anmelde
           </button>`
        : ""}
      ${hasReviewed
        ? `<span class="text-muted" style="font-size:0.85rem;font-style:italic;">
             Du har allerede anmeldt denne boken
           </span>`
        : ""}
    </div>

    <div id="reviews-list">
      ${reviews.length
        ? reviews.map(r => reviewCardHTML(r, isAdmin)).join("")
        : `<div class="empty-state">
             <span class="empty-icon">✍️</span>
             <p>Ingen anmeldelser ennå – bli den første!</p>
           </div>`}
    </div>`;
}

/* ══════════════════════════════════════════════════════════════
   LEGG TIL BOK
══════════════════════════════════════════════════════════════ */

/** Åpner modal for å legge til ny bok */
window.openAddBook = function () {
  if (!window.currentUser) { navigate("login"); return; }
  addBookRating = 0;
  clearAddBookForm();
  updateStarInput("add-book-stars", 0);
  openModal("modal-add-book");
};

/** Sender inn ny bok til Firestore */
window.submitBook = async function () {
  if (!window.currentUser) return;

  const title      = document.getElementById("book-title")?.value.trim();
  const author     = document.getElementById("book-author")?.value.trim();
  const category   = document.getElementById("book-category")?.value;
  const isbn       = document.getElementById("book-isbn")?.value.trim();
  const desc       = document.getElementById("book-desc")?.value.trim();
  const reviewText = document.getElementById("book-review-text")?.value.trim();

  // Validering
  if (!title)      { toast("Tittel er påkrevd",         "error"); return; }
  if (!author)     { toast("Forfatter er påkrevd",       "error"); return; }
  if (!category)   { toast("Velg en kategori",           "error"); return; }
  if (!addBookRating) { toast("Sett en stjernekvalitet", "error"); return; }
  if (!reviewText) { toast("Skriv en anmeldelse",        "error"); return; }

  showLoader(true);
  try {
    // Legg til bok
    const bookRef = await addDoc(collection(db, "books"), {
      title,
      author,
      category,
      isbn:        isbn || "",
      description: desc || "",
      addedBy:     window.currentUser.uid,
      addedByName: window.currentUser.displayName || window.currentUser.email,
      avgRating:   addBookRating,
      reviewCount: 1,
      createdAt:   serverTimestamp()
    });

    // Legg til første anmeldelse
    await addDoc(collection(db, "reviews"), {
      bookId:    bookRef.id,
      userId:    window.currentUser.uid,
      userName:  window.currentUser.displayName || window.currentUser.email,
      rating:    addBookRating,
      text:      reviewText,
      upvotes:   0,
      downvotes: 0,
      votes:     {},
      createdAt: serverTimestamp()
    });

    closeModal("modal-add-book");
    clearAddBookForm();
    toast("Boken ble lagt til! 📚", "success");
    await loadBooks();
    navigate("books");
  } catch {
    toast("Noe gikk galt – prøv igjen", "error");
  } finally {
    showLoader(false);
  }
};

/** Tømmer skjemaet for ny bok */
function clearAddBookForm() {
  ["book-title", "book-author", "book-isbn", "book-desc", "book-review-text"]
    .forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
  const cat = document.getElementById("book-category");
  if (cat) cat.value = "";
  addBookRating = 0;
  updateStarInput("add-book-stars", 0);
}

/* ══════════════════════════════════════════════════════════════
   SLETT BOK (ADMIN)
══════════════════════════════════════════════════════════════ */

/** Viser bekreftelsesdialog før sletting av bok */
window.confirmDeleteBook = function (bookId) {
  confirmAction(
    "Er du sikker på at du vil slette denne boken og alle tilhørende anmeldelser? Dette kan ikke angres.",
    () => deleteBook(bookId)
  );
};

/** Sletter bok og alle tilhørende anmeldelser */
window.deleteBook = async function (bookId) {
  showLoader(true);
  try {
    // Slett alle anmeldelser for boken
    const rSnap = await getDocs(
      query(collection(db, "reviews"), where("bookId", "==", bookId))
    );
    const deletePromises = rSnap.docs.map(d => deleteDoc(d.ref));
    await Promise.all(deletePromises);

    // Slett boken
    await deleteDoc(doc(db, "books", bookId));

    toast("Boken ble slettet", "success");
    navigate("books");
    await loadBooks();
  } catch {
    toast("Kunne ikke slette boken", "error");
  } finally {
    showLoader(false);
  }
};

/* ══════════════════════════════════════════════════════════════
   STJERNEVURDERING-INPUT
══════════════════════════════════════════════════════════════ */

/** Initialiserer stjernevurdering-input for et gitt container-ID */
window.initStarInput = function (containerId, onSetCallback) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const stars = container.querySelectorAll("span");

  stars.forEach(star => {
    const val = parseInt(star.dataset.v);

    star.addEventListener("mouseenter", () => {
      updateStarInput(containerId, val, true);
    });
    star.addEventListener("mouseleave", () => {
      updateStarInput(containerId, onSetCallback(), false);
    });
    star.addEventListener("click", () => {
      onSetCallback(val);
      updateStarInput(containerId, val);
    });
    star.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onSetCallback(val);
        updateStarInput(containerId, val);
      }
    });
  });
};

/** Oppdaterer visuell tilstand for stjerner */
window.updateStarInput = function (containerId, value, isHover = false) {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.querySelectorAll("span").forEach(star => {
    const v = parseInt(star.dataset.v);
    star.classList.toggle("lit",   !isHover && v <= value);
    star.classList.toggle("hover", isHover  && v <= value);
  });
};

/* ══════════════════════════════════════════════════════════════
   HJELPEFUNKSJONER (eksportert til window)
══════════════════════════════════════════════════════════════ */

/** Returnerer HTML-streng med stjerner (fylt/tom) */
window.starsHTML = function (avg) {
  const full = Math.round(avg);
  return "★".repeat(full) + "☆".repeat(5 - full);
};

/** Formaterer Firestore Timestamp til norsk datostreng */
window.formatDate = function (ts) {
  if (!ts) return "";
  const date = ts.toDate ? ts.toDate() : new Date(ts.seconds * 1000);
  return date.toLocaleDateString("nb-NO", {
    day:   "numeric",
    month: "long",
    year:  "numeric"
  });
};

/** Escape HTML – forhindrer XSS */
window.esc = function (str) {
  if (str == null) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
};

/** Returnerer HTML for ett anmeldelses-kort (brukes i bookdetalj) */
window.reviewCardHTML = function (r, isAdmin) {
  const uid      = window.currentUser?.uid;
  const myVote   = r.votes?.[uid];
  const isOwner  = uid && r.userId === uid;

  return `
    <div class="review-card" id="rev-${r.id}">
      <div class="review-header">
        <span class="reviewer-name">${esc(r.userName || "Anonym")}</span>
        <span class="stars stars-sm"
          aria-label="${r.rating} av 5 stjerner">
          ${starsHTML(r.rating || 0)}
        </span>
        <span class="review-date">${formatDate(r.createdAt)}</span>
      </div>
      <p class="review-text">${esc(r.text)}</p>
      <div class="review-footer">
        <button
          class="vote-btn ${myVote === "up" ? "voted-up" : ""}"
          onclick="voteReview('${r.id}', 'up')"
          aria-label="Positiv tilbakemelding (${r.upvotes || 0})">
          👍 ${r.upvotes || 0}
        </button>
        <button
          class="vote-btn ${myVote === "down" ? "voted-down" : ""}"
          onclick="voteReview('${r.id}', 'down')"
          aria-label="Negativ tilbakemelding (${r.downvotes || 0})">
          👎 ${r.downvotes || 0}
        </button>
        <button
          class="report-btn"
          onclick="openReport('review', '${r.id}')"
          aria-label="Rapporter denne anmeldelsen">
          🚩 Rapporter
        </button>
        ${isAdmin || isOwner
          ? `<button class="btn btn-danger btn-xs"
               onclick="confirmDeleteReview('${r.id}', '${r.bookId}')">
               Slett
             </button>`
          : ""}
      </div>
    </div>`;
};

/* ── INITIALISER STJERNEINPUT VED MODAL-ÅPNING ───────────────── */
document.addEventListener("DOMContentLoaded", () => {
  // Legg til bok – stjerner
  initStarInput("add-book-stars",
    (val) => {
      if (val !== undefined) addBookRating = val;
      return addBookRating;
    }
  );
});