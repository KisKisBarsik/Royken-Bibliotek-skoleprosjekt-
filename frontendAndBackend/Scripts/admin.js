/* ═══════════════════════════════════════════════════════════════
   RØYKEN VGS – DIGITALT BIBLIOTEK
   Administrasjon  |  admin.js

   Håndterer:
   · Tilgangskontroll – kun administratorer
   · Vise og behandle rapporter
   · Liste og slette alle bøker
   · Liste brukere og tildele admin-rolle
   · Fanenavigasjon i admin-panelet
   ═══════════════════════════════════════════════════════════════ */

import { db } from "./firebase-config.js";

import {
  collection,
  doc,
  getDocs,
  getDoc,
  deleteDoc,
  updateDoc,
  query,
  orderBy,
  where,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

/* ══════════════════════════════════════════════════════════════
   TILGANGSKONTROLL
══════════════════════════════════════════════════════════════ */

/**
 * Sjekker om innlogget bruker er administrator.
 * Navigerer til forsiden med feilmelding hvis ikke.
 * @returns {boolean}
 */
function requireAdmin() {
  if (!window.currentUser || !window.currentUserData?.isAdmin) {
    toast("Ingen tilgang – kun administratorer", "error");
    navigate("home");
    return false;
  }
  return true;
}

/* ══════════════════════════════════════════════════════════════
   FANENAVIGASJON
══════════════════════════════════════════════════════════════ */

/**
 * Bytter aktiv fane i admin-panelet.
 * @param {"reports"|"books"|"users"} tab
 */
window.switchAdminTab = function (tab) {
  if (!requireAdmin()) return;

  const tabs  = ["reports", "books", "users"];
  const btns  = document.querySelectorAll(".tab-btn");

  // Oppdater knapper
  btns.forEach((btn, i) => {
    btn.classList.toggle("active", tabs[i] === tab);
    btn.setAttribute("aria-selected", tabs[i] === tab ? "true" : "false");
  });

  // Oppdater faneinnhold
  tabs.forEach(t => {
    const pane = document.getElementById(`admin-tab-${t}`);
    if (pane) pane.classList.toggle("active", t === tab);
  });

  // Last innhold for valgt fane
  if (tab === "reports") loadAdminReports();
  else if (tab === "books") loadAdminBooks();
  else if (tab === "users") loadAdminUsers();
};

/* ══════════════════════════════════════════════════════════════
   LAST ADMIN-PANEL
══════════════════════════════════════════════════════════════ */

/**
 * Kalles fra app.js når admin-siden navigeres til.
 * Laster alle tre fanene i bakgrunnen.
 */
window.loadAdminPanel = async function () {
  if (!requireAdmin()) return;
  await loadAdminReports();
};

/* ══════════════════════════════════════════════════════════════
   FANE 1 – RAPPORTER
══════════════════════════════════════════════════════════════ */

/** Laster og viser alle rapporter, nyeste først */
async function loadAdminReports() {
  const el = document.getElementById("admin-tab-reports");
  if (!el) return;

  el.innerHTML = '<div class="spinner"></div>';

  try {
    const q    = query(collection(db, "reports"), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    const reports = snap.docs.map(d => ({ reportDocId: d.id, ...d.data() }));

    if (reports.length === 0) {
      el.innerHTML = `
        <div class="empty-state">
          <span class="empty-icon">✅</span>
          <p>Ingen rapporter – alt ser bra ut!</p>
        </div>`;
      return;
    }

    // Tell antall ventende
    const pending = reports.filter(r => r.status === "pending").length;

    el.innerHTML = `
      <p style="font-size:0.85rem; color:var(--muted); margin-bottom:1.25rem;">
        ${reports.length} rapport${reports.length !== 1 ? "er" : ""} totalt
        ${pending > 0
          ? `· <strong style="color:var(--rust)">${pending} venter behandling</strong>`
          : "· ingen venter behandling"}
      </p>
      ${reports.map(reportItemHTML).join("")}`;

  } catch {
    el.innerHTML = '<p class="text-muted">Kunne ikke laste rapporter.</p>';
  }
}

/** Returnerer HTML for ett rapport-element */
function reportItemHTML(r) {
  const isPending  = r.status === "pending";
  const contentId  = r.contentId || r.id; // contentId = ID på selve innholdet

  return `
    <div class="report-item" id="report-${r.reportDocId}">
      <div class="report-meta">
        <span class="badge ${isPending ? "badge-pending" : "badge-solved"}">
          ${isPending ? "⏳ Venter" : "✅ Løst"}
        </span>
        &nbsp;·&nbsp;
        Rapportert av <strong>${esc(r.reportedByName || "ukjent")}</strong>
        &nbsp;·&nbsp;
        ${formatDate(r.createdAt)}
        &nbsp;·&nbsp;
        Type: <strong>${esc(r.type)}</strong>
      </div>

      <div class="report-reason">📌 Årsak: ${esc(r.reason)}</div>

      ${r.comment
        ? `<div class="report-comment">
             💬 "${esc(r.comment)}"
           </div>`
        : ""}

      <div class="report-actions">
        ${r.type === "review"
          ? `<button class="btn btn-danger btn-xs"
               onclick="adminDeleteReportedContent('${r.reportDocId}', 'review', '${contentId}')">
               🗑 Slett anmeldelse
             </button>`
          : ""}
        ${r.type === "book"
          ? `<button class="btn btn-danger btn-xs"
               onclick="adminDeleteReportedContent('${r.reportDocId}', 'book', '${contentId}')">
               🗑 Slett bok
             </button>`
          : ""}
        ${isPending
          ? `<button class="btn btn-secondary btn-xs"
               onclick="adminResolveReport('${r.reportDocId}')">
               ✅ Merk som løst
             </button>`
          : ""}
        <button class="btn btn-ghost btn-xs"
          onclick="adminDeleteReport('${r.reportDocId}')">
          🗑 Slett rapport
        </button>
      </div>
    </div>`;
}

/* ── BEHANDLE RAPPORT ────────────────────────────────────────── */

/** Sletter det rapporterte innholdet og markerer rapporten som løst */
window.adminDeleteReportedContent = async function (reportId, type, contentId) {
  if (!requireAdmin()) return;

  confirmAction(
    `Er du sikker på at du vil slette dette ${type === "book" ? "boken" : "anmeldelsen"}?`,
    async () => {
      showLoader(true);
      try {
        if (type === "review") {
          // Hent anmeldelsen for å finne bookId
          const revSnap = await getDoc(doc(db, "reviews", contentId));
          if (revSnap.exists()) {
            const bookId = revSnap.data().bookId;
            await deleteDoc(doc(db, "reviews", contentId));
            await recalcRating(bookId);
          }
        } else if (type === "book") {
          // Slett alle anmeldelser for boken også
          const rSnap = await getDocs(
            query(collection(db, "reviews"), where("bookId", "==", contentId))
          );
          await Promise.all(rSnap.docs.map(d => deleteDoc(d.ref)));
          await deleteDoc(doc(db, "books", contentId));
        }

        // Merk rapporten som løst
        await updateDoc(doc(db, "reports", reportId), {
          status:     "resolved",
          resolvedAt: serverTimestamp()
        });

        toast("Innhold slettet og rapport løst ✅", "success");
        await loadAdminReports();

      } catch {
        toast("Kunne ikke slette innholdet", "error");
      } finally {
        showLoader(false);
      }
    }
  );
};

/** Markerer en rapport som løst uten å slette innhold */
window.adminResolveReport = async function (reportId) {
  if (!requireAdmin()) return;

  try {
    await updateDoc(doc(db, "reports", reportId), {
      status:     "resolved",
      resolvedAt: serverTimestamp()
    });
    toast("Rapport merket som løst ✅", "success");
    await loadAdminReports();
  } catch {
    toast("Kunne ikke oppdatere rapporten", "error");
  }
};

/** Sletter en rapport permanent */
window.adminDeleteReport = async function (reportId) {
  if (!requireAdmin()) return;

  confirmAction(
    "Slett denne rapporten permanent?",
    async () => {
      try {
        await deleteDoc(doc(db, "reports", reportId));
        toast("Rapport slettet", "success");
        await loadAdminReports();
      } catch {
        toast("Kunne ikke slette rapporten", "error");
      }
    }
  );
};

/* ══════════════════════════════════════════════════════════════
   FANE 2 – ALLE BØKER
══════════════════════════════════════════════════════════════ */

/** Laster og viser alle bøker i admin-panelet */
async function loadAdminBooks() {
  const el = document.getElementById("admin-tab-books");
  if (!el) return;

  el.innerHTML = '<div class="spinner"></div>';

  try {
    const q    = query(collection(db, "books"), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    const books = snap.docs.map(d => ({ id: d.id, ...d.data() }));

    if (books.length === 0) {
      el.innerHTML = `
        <div class="empty-state">
          <span class="empty-icon">📭</span>
          <p>Ingen bøker i biblioteket ennå.</p>
        </div>`;
      return;
    }

    el.innerHTML = `
      <p style="font-size:0.85rem; color:var(--muted); margin-bottom:1.25rem;">
        ${books.length} bok${books.length !== 1 ? "er" : ""} totalt
      </p>
      <div>
        ${books.map(adminBookRowHTML).join("")}
      </div>`;

  } catch {
    el.innerHTML = '<p class="text-muted">Kunne ikke laste bøker.</p>';
  }
}

/** Returnerer HTML for én bok-rad i admin-listen */
function adminBookRowHTML(b) {
  const avg   = (b.avgRating || 0).toFixed(1);
  const count = b.reviewCount || 0;

  return `
    <div class="admin-list-item">
      <div class="admin-list-info">
        <div class="admin-list-title">${esc(b.title)}</div>
        <div class="admin-list-sub">
          av ${esc(b.author)}
          &nbsp;·&nbsp;
          ${b.category
            ? `<span class="book-category">${esc(b.category)}</span>`
            : ""}
          &nbsp;·&nbsp;
          ⭐ ${avg} (${count} anmeldelse${count !== 1 ? "r" : ""})
          &nbsp;·&nbsp;
          Lagt til av ${esc(b.addedByName || "ukjent")}
          &nbsp;·&nbsp;
          ${formatDate(b.createdAt)}
        </div>
      </div>
      <button class="btn btn-secondary btn-xs"
        onclick="openBook('${b.id}')">
        Vis
      </button>
      <button class="btn btn-danger btn-xs"
        onclick="adminConfirmDeleteBook('${b.id}', '${esc(b.title)}')">
        🗑 Slett
      </button>
    </div>`;
}

/** Bekreftelsesdialog for sletting av bok fra admin-panelet */
window.adminConfirmDeleteBook = function (bookId, title) {
  if (!requireAdmin()) return;

  confirmAction(
    `Er du sikker på at du vil slette "${title}" og alle tilhørende anmeldelser?`,
    async () => {
      showLoader(true);
      try {
        // Slett alle anmeldelser
        const rSnap = await getDocs(
          query(collection(db, "reviews"), where("bookId", "==", bookId))
        );
        await Promise.all(rSnap.docs.map(d => deleteDoc(d.ref)));

        // Slett boken
        await deleteDoc(doc(db, "books", bookId));

        toast("Boken ble slettet ✅", "success");
        await loadAdminBooks();

      } catch {
        toast("Kunne ikke slette boken", "error");
      } finally {
        showLoader(false);
      }
    }
  );
};

/* ══════════════════════════════════════════════════════════════
   FANE 3 – BRUKERE
══════════════════════════════════════════════════════════════ */

/** Laster og viser alle registrerte brukere */
async function loadAdminUsers() {
  const el = document.getElementById("admin-tab-users");
  if (!el) return;

  el.innerHTML = '<div class="spinner"></div>';

  try {
    const snap  = await getDocs(collection(db, "users"));
    const users = snap.docs.map(d => ({ id: d.id, ...d.data() }));

    // Sorter: admins først, deretter alfabetisk
    users.sort((a, b) => {
      if (a.isAdmin && !b.isAdmin) return -1;
      if (!a.isAdmin && b.isAdmin) return 1;
      return (a.name || "").localeCompare(b.name || "", "no");
    });

    if (users.length === 0) {
      el.innerHTML = `
        <div class="empty-state">
          <span class="empty-icon">👤</span>
          <p>Ingen registrerte brukere.</p>
        </div>`;
      return;
    }

    const adminCount = users.filter(u => u.isAdmin).length;

    el.innerHTML = `
      <p style="font-size:0.85rem; color:var(--muted); margin-bottom:1.25rem;">
        ${users.length} bruker${users.length !== 1 ? "e" : ""} totalt
        · ${adminCount} administrator${adminCount !== 1 ? "er" : ""}
      </p>
      <div>
        ${users.map(u => adminUserRowHTML(u)).join("")}
      </div>`;

  } catch {
    el.innerHTML = '<p class="text-muted">Kunne ikke laste brukere.</p>';
  }
}

/** Returnerer HTML for én bruker-rad i admin-listen */
function adminUserRowHTML(u) {
  const isSelf = window.currentUser?.uid === u.id;

  return `
    <div class="admin-list-item" id="user-row-${u.id}">
      <div class="user-avatar" aria-hidden="true"
        style="width:34px;height:34px;font-size:0.9rem;flex-shrink:0;">
        ${(u.name || u.email || "?").charAt(0).toUpperCase()}
      </div>
      <div class="admin-list-info">
        <div class="admin-list-title">
          ${esc(u.name || "Ukjent navn")}
          ${isSelf
            ? `<span style="font-size:0.75rem;color:var(--muted);"> (deg)</span>`
            : ""}
        </div>
        <div class="admin-list-sub">
          ${esc(u.email || "")}
          &nbsp;·&nbsp;
          Registrert ${formatDate(u.createdAt)}
        </div>
      </div>

      <span class="badge ${u.isAdmin ? "badge-admin" : "badge-user"}">
        ${u.isAdmin ? "🛡️ Admin" : "👤 Bruker"}
      </span>

      ${!u.isAdmin && !isSelf
        ? `<button class="btn btn-secondary btn-xs"
             onclick="adminMakeAdmin('${u.id}', '${esc(u.name || u.email)}')">
             Gjør til admin
           </button>`
        : ""}

      ${u.isAdmin && !isSelf
        ? `<button class="btn btn-ghost btn-xs"
             onclick="adminRemoveAdmin('${u.id}', '${esc(u.name || u.email)}')">
             Fjern admin
           </button>`
        : ""}
    </div>`;
}

/* ── ADMINISTRER BRUKERROLLER ────────────────────────────────── */

/** Gir en bruker administrator-rollen */
window.adminMakeAdmin = async function (userId, userName) {
  if (!requireAdmin()) return;

  confirmAction(
    `Gi ${userName} administrator-rettigheter?`,
    async () => {
      try {
        await updateDoc(doc(db, "users", userId), { isAdmin: true });
        toast(`${userName} er nå administrator 🛡️`, "success");
        await loadAdminUsers();
      } catch {
        toast("Kunne ikke oppdatere rollen", "error");
      }
    }
  );
};

/** Fjerner administrator-rollen fra en bruker */
window.adminRemoveAdmin = async function (userId, userName) {
  if (!requireAdmin()) return;

  confirmAction(
    `Fjerne administrator-rettigheter fra ${userName}?`,
    async () => {
      try {
        await updateDoc(doc(db, "users", userId), { isAdmin: false });
        toast(`Admin-rettigheter fjernet fra ${userName}`, "success");
        await loadAdminUsers();
      } catch {
        toast("Kunne ikke oppdatere rollen", "error");
      }
    }
  );
};

/* ══════════════════════════════════════════════════════════════
   HJELPEFUNKSJON – REKALKULER BOKENS GJENNOMSNITT
══════════════════════════════════════════════════════════════ */

/** Henter alle anmeldelser for en bok og oppdaterer snitt */
async function recalcRating(bookId) {
  try {
    const rSnap   = await getDocs(
      query(collection(db, "reviews"), where("bookId", "==", bookId))
    );
    const reviews = rSnap.docs.map(d => d.data());
    const count   = reviews.length;
    const avg     = count > 0
      ? reviews.reduce((s, r) => s + (r.rating || 0), 0) / count
      : 0;

    await updateDoc(doc(db, "books", bookId), {
      avgRating:   parseFloat(avg.toFixed(2)),
      reviewCount: count
    });
  } catch {
    // Stille feil – ikke kritisk
  }
}

/* ══════════════════════════════════════════════════════════════
   LYTT PÅ AUTH-EVENT – last admin-panel når klar
══════════════════════════════════════════════════════════════ */
document.addEventListener("authReady", ({ detail }) => {
  // Hvis admin-siden allerede er aktiv når auth lastes (f.eks. etter refresh)
  const adminPage = document.getElementById("page-admin");
  if (adminPage?.classList.contains("active") && detail.user) {
    loadAdminPanel();
  }
});
