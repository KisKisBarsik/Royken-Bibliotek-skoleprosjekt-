/* ═══════════════════════════════════════════════════════════════
   RØYKEN VGS – DIGITALT BIBLIOTEK
   Anmeldelser  |  reviews.js

   Håndterer:
   · Legge til ny anmeldelse på en bok
   · Oppdatere bokens gjennomsnittskarakter etter ny anmeldelse
   · Stemme på anmeldelser (👍 / 👎) – én stemme per bruker
   · Rapportere upassende anmeldelser
   · Slette anmeldelse (admin eller eier)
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
  serverTimestamp,
  increment
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

/* ── MODUL-TILSTAND ──────────────────────────────────────────── */
let reviewRating        = 0;    // Valgt stjerneverdi i anmeldelses-modal
let pendingReportTarget = null; // { type, id } for rapporten som er under arbeid

/* ══════════════════════════════════════════════════════════════
   LEGG TIL ANMELDELSE
══════════════════════════════════════════════════════════════ */

/** Åpner modal for å skrive en ny anmeldelse */
window.openAddReview = function () {
  if (!window.currentUser) {
    navigate("login");
    return;
  }
  reviewRating = 0;
  updateStarInput("review-stars", 0);

  const textarea = document.getElementById("review-text");
  if (textarea) textarea.value = "";

  openModal("modal-add-review");
};

/** Sender inn ny anmeldelse til Firestore */
window.submitReview = async function () {
  if (!window.currentUser || !window.currentBookId) return;

  const text = document.getElementById("review-text")?.value.trim();

  // Validering
  if (!reviewRating) {
    toast("Velg en stjernekvalitet",  "error");
    return;
  }
  if (!text) {
    toast("Anmeldelsen kan ikke være tom", "error");
    return;
  }
  if (text.length < 10) {
    toast("Anmeldelsen er for kort – skriv litt mer", "error");
    return;
  }

  showLoader(true);
  try {
    // Sjekk om brukeren allerede har anmeldt denne boken
    const existingSnap = await getDocs(query(
      collection(db, "reviews"),
      where("bookId",  "==", window.currentBookId),
      where("userId",  "==", window.currentUser.uid)
    ));

    if (!existingSnap.empty) {
      toast("Du har allerede anmeldt denne boken", "error");
      closeModal("modal-add-review");
      return;
    }

    // Lagre anmeldelsen
    await addDoc(collection(db, "reviews"), {
      bookId:    window.currentBookId,
      userId:    window.currentUser.uid,
      userName:  window.currentUser.displayName || window.currentUser.email,
      rating:    reviewRating,
      text,
      upvotes:   0,
      downvotes: 0,
      votes:     {},
      createdAt: serverTimestamp()
    });

    // Oppdater bokens gjennomsnittskarakter og anmeldelsestall
    await recalculateBookRating(window.currentBookId);

    closeModal("modal-add-review");
    toast("Anmeldelsen er publisert! ✍️", "success");

    // Last bokdetalj-siden på nytt
    await openBook(window.currentBookId);

  } catch {
    toast("Noe gikk galt – prøv igjen", "error");
  } finally {
    showLoader(false);
  }
};

/* ══════════════════════════════════════════════════════════════
   STEMME PÅ ANMELDELSE
══════════════════════════════════════════════════════════════ */

/**
 * Gir positiv eller negativ tilbakemelding på en anmeldelse.
 * Samme bruker kan ikke stemme to ganger – men kan trekke tilbake stemmen.
 *
 * @param {string} reviewId - ID på anmeldelsen
 * @param {string} dir      - "up" eller "down"
 */
window.voteReview = async function (reviewId, dir) {
  if (!window.currentUser) {
    toast("Du må være innlogget for å stemme", "error");
    return;
  }

  try {
    const ref  = doc(db, "reviews", reviewId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;

    const data    = snap.data();
    const votes   = { ...(data.votes || {}) };
    const uid     = window.currentUser.uid;
    const prevDir = votes[uid]; // Tidligere stemme (eller undefined)

    const updates = { votes };

    if (prevDir === dir) {
      // Trekk tilbake stemmen
      delete updates.votes[uid];
      updates[dir === "up" ? "upvotes" : "downvotes"] = increment(-1);
    } else {
      // Fjern gammel stemme hvis finnes
      if (prevDir) {
        updates[prevDir === "up" ? "upvotes" : "downvotes"] = increment(-1);
      }
      // Legg til ny stemme
      updates.votes[uid] = dir;
      updates[dir === "up" ? "upvotes" : "downvotes"] = increment(1);
    }

    await updateDoc(ref, updates);

    // Refresh bokdetalj-siden for å vise oppdaterte stemmetall
    await openBook(window.currentBookId);

  } catch {
    toast("Kunne ikke registrere stemme", "error");
  }
};

/* ══════════════════════════════════════════════════════════════
   RAPPORTER INNHOLD
══════════════════════════════════════════════════════════════ */

/**
 * Åpner rapporteringmodal for enten en anmeldelse eller en bok.
 *
 * @param {string} type - "review" eller "book"
 * @param {string} id   - ID på innholdet som rapporteres
 */
window.openReport = function (type, id) {
  if (!window.currentUser) {
    toast("Du må være innlogget for å rapportere", "error");
    return;
  }

  pendingReportTarget = { type, id };

  const commentField = document.getElementById("report-comment");
  const reasonField  = document.getElementById("report-reason");
  if (commentField) commentField.value = "";
  if (reasonField)  reasonField.selectedIndex = 0;

  openModal("modal-report");
};

/** Sender inn rapporten til Firestore */
window.submitReport = async function () {
  if (!pendingReportTarget || !window.currentUser) return;

  const reason  = document.getElementById("report-reason")?.value;
  const comment = document.getElementById("report-comment")?.value.trim();

  if (!reason) {
    toast("Velg en årsak", "error");
    return;
  }

  showLoader(true);
  try {
    await addDoc(collection(db, "reports"), {
      type:           pendingReportTarget.type,
      contentId:      pendingReportTarget.id,
      reason,
      comment:        comment || "",
      reportedBy:     window.currentUser.uid,
      reportedByName: window.currentUser.displayName || window.currentUser.email,
      status:         "pending",
      createdAt:      serverTimestamp()
    });

    closeModal("modal-report");
    toast("Rapport sendt – takk! Vi ser på det.", "success");
    pendingReportTarget = null;

  } catch {
    toast("Kunne ikke sende rapport – prøv igjen", "error");
  } finally {
    showLoader(false);
  }
};

/* ══════════════════════════════════════════════════════════════
   SLETT ANMELDELSE
══════════════════════════════════════════════════════════════ */

/**
 * Viser bekreftelsesdialog og sletter deretter anmeldelsen.
 * Kan brukes av admin eller av anmeldelsens eier.
 */
window.confirmDeleteReview = function (reviewId, bookId) {
  confirmAction(
    "Er du sikker på at du vil slette denne anmeldelsen?",
    () => deleteReview(reviewId, bookId)
  );
};

/** Sletter en anmeldelse og oppdaterer bokens gjennomsnitt */
window.deleteReview = async function (reviewId, bookId) {
  showLoader(true);
  try {
    await deleteDoc(doc(db, "reviews", reviewId));
    await recalculateBookRating(bookId);

    toast("Anmeldelsen ble slettet", "success");

    // Oppdater visningen
    if (window.currentBookId === bookId) {
      await openBook(bookId);
    }
  } catch {
    toast("Kunne ikke slette anmeldelsen", "error");
  } finally {
    showLoader(false);
  }
};

/* ══════════════════════════════════════════════════════════════
   HJELPEFUNKSJON – REKALKULER BOKENS GJENNOMSNITT
══════════════════════════════════════════════════════════════ */

/**
 * Henter alle anmeldelser for en bok og oppdaterer
 * avgRating og reviewCount på boken.
 */
async function recalculateBookRating(bookId) {
  const rSnap = await getDocs(
    query(collection(db, "reviews"), where("bookId", "==", bookId))
  );

  const reviews = rSnap.docs.map(d => d.data());
  const count   = reviews.length;
  const avg     = count > 0
    ? reviews.reduce((sum, r) => sum + (r.rating || 0), 0) / count
    : 0;

  await updateDoc(doc(db, "books", bookId), {
    avgRating:   parseFloat(avg.toFixed(2)),
    reviewCount: count
  });
}

/* ══════════════════════════════════════════════════════════════
   INITIALISER STJERNEVURDERING FOR ANMELDELSES-MODAL
══════════════════════════════════════════════════════════════ */
document.addEventListener("DOMContentLoaded", () => {
  initStarInput("review-stars",
    (val) => {
      if (val !== undefined) reviewRating = val;
      return reviewRating;
    }
  );
});
