/* ═══════════════════════════════════════════════════════════════
   RØYKEN VGS – DIGITALT BIBLIOTEK
   Autentisering  |  auth.js

   Håndterer:
   · Innlogging og utlogging via Firebase Auth
   · Brukerregistrering
   · Lytte på auth-tilstand (onAuthStateChanged)
   · Rendring av bruker-menyen i headeren
   · Eksponering av currentUser og currentUserData globalt
   ═══════════════════════════════════════════════════════════════ */

import {
  auth, db
} from "./firebase-config.js";

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

/* ── GLOBAL TILSTAND ─────────────────────────────────────────── */
// Gjøres tilgjengelig for de andre modulene via window
window.currentUser     = null;   // Firebase Auth-bruker
window.currentUserData = null;   // Ekstra brukerdata fra Firestore

/* ── LYTTE PÅ AUTH-TILSTAND ──────────────────────────────────── */
onAuthStateChanged(auth, async (user) => {
  window.currentUser = user;

  if (user) {
    // Hent ekstra data (navn, isAdmin, osv.) fra Firestore
    try {
      const snap = await getDoc(doc(db, "users", user.uid));
      window.currentUserData = snap.exists() ? snap.data() : {};
    } catch {
      window.currentUserData = {};
    }
  } else {
    window.currentUserData = null;
  }

  // Oppdater UI-elementer som avhenger av innloggingsstatus
  renderUserNav();
  updateAuthDependentUI();

  // Varsle resten av appen om at auth er klar / endret
  document.dispatchEvent(new CustomEvent("authReady", { detail: { user } }));
});

/* ── LOGG INN ────────────────────────────────────────────────── */
window.doLogin = async function () {
  const email = document.getElementById("login-email").value.trim();
  const pw    = document.getElementById("login-password").value;

  if (!email || !pw) {
    toast("Fyll inn e-post og passord", "error");
    return;
  }

  showLoader(true);
  try {
    await signInWithEmailAndPassword(auth, email, pw);
    toast("Innlogget – velkommen tilbake! 👋", "success");
    clearLoginForm();
    navigate("home");
  } catch (err) {
    const msg = authErrorMessage(err.code);
    toast(msg, "error");
  } finally {
    showLoader(false);
  }
};

/* ── REGISTRER ───────────────────────────────────────────────── */
window.doRegister = async function () {
  const name  = document.getElementById("reg-name").value.trim();
  const email = document.getElementById("reg-email").value.trim();
  const pw    = document.getElementById("reg-password").value;

  // Validering
  if (!name || !email || !pw) {
    toast("Fyll inn alle feltene", "error");
    return;
  }
  if (pw.length < 6) {
    toast("Passordet må være minst 6 tegn", "error");
    return;
  }
  if (!isValidEmail(email)) {
    toast("Skriv inn en gyldig e-postadresse", "error");
    return;
  }

  showLoader(true);
  try {
    // Opprett bruker i Firebase Auth
    const cred = await createUserWithEmailAndPassword(auth, email, pw);

    // Sett visningsnavn
    await updateProfile(cred.user, { displayName: name });

    // Lagre ekstra data i Firestore
    await setDoc(doc(db, "users", cred.user.uid), {
      name,
      email,
      isAdmin:   false,
      createdAt: serverTimestamp()
    });

    toast("Konto opprettet – velkommen! 🎉", "success");
    clearRegisterForm();
    navigate("home");
  } catch (err) {
    const msg = authErrorMessage(err.code);
    toast(msg, "error");
  } finally {
    showLoader(false);
  }
};

/* ── LOGG UT ─────────────────────────────────────────────────── */
window.doLogout = async function () {
  try {
    await signOut(auth);
    toast("Du er nå logget ut", "info");
    navigate("home");
  } catch {
    toast("Noe gikk galt ved utlogging", "error");
  }
};

/* ── RENDER BRUKER-MENY ──────────────────────────────────────── */
function renderUserNav() {
  const el = document.getElementById("user-nav");
  if (!el) return;

  if (window.currentUser) {
    const name    = window.currentUser.displayName
                    || window.currentUser.email.split("@")[0];
    const initial = name.charAt(0).toUpperCase();
    const isAdmin = window.currentUserData?.isAdmin;

    el.innerHTML = `
      <div class="user-chip" title="${escapeHTML(window.currentUser.email)}">
        <div class="user-avatar" aria-hidden="true">${initial}</div>
        <span>${escapeHTML(name)}</span>
      </div>
      <button class="nav-btn" onclick="doLogout()">Logg ut</button>
    `;

    // Vis admin-knapp
    const adminBtn = document.getElementById("nav-admin-btn");
    if (adminBtn) adminBtn.style.display = isAdmin ? "" : "none";

  } else {
    el.innerHTML = `
      <button class="nav-btn" onclick="navigate('login')">Logg inn</button>
      <button class="nav-btn nav-btn-cta" onclick="navigate('register')">Registrer</button>
    `;

    // Skjul admin-knapp
    const adminBtn = document.getElementById("nav-admin-btn");
    if (adminBtn) adminBtn.style.display = "none";
  }
}

/* ── OPPDATER AUTH-AVHENGIG UI ───────────────────────────────── */
function updateAuthDependentUI() {
  // «Legg til bok»-knapp på bøkersiden
  const addBookBtn = document.getElementById("add-book-btn");
  if (addBookBtn) {
    addBookBtn.style.display = window.currentUser ? "" : "none";
  }

  // Hero-CTA-knapp på forsiden
  const heroCta = document.getElementById("hero-cta-btn");
  if (heroCta) {
    if (window.currentUser) {
      heroCta.textContent = "➕ Legg til en bok";
      heroCta.onclick     = () => openModal("modal-add-book");
    } else {
      heroCta.textContent = "Logg inn for å bidra";
      heroCta.onclick     = () => navigate("login");
    }
  }
}

/* ── HJELPEFUNKSJONER ────────────────────────────────────────── */

/** Oversett Firebase Auth-feilkoder til norske meldinger */
function authErrorMessage(code) {
  const messages = {
    "auth/invalid-email":            "Ugyldig e-postadresse",
    "auth/user-not-found":           "Ingen konto funnet med denne e-posten",
    "auth/wrong-password":           "Feil passord",
    "auth/invalid-credential":       "Feil e-post eller passord",
    "auth/email-already-in-use":     "E-postadressen er allerede i bruk",
    "auth/weak-password":            "Passordet er for svakt – bruk minst 6 tegn",
    "auth/too-many-requests":        "For mange forsøk. Prøv igjen senere",
    "auth/network-request-failed":   "Nettverksfeil – sjekk internettforbindelsen",
    "auth/user-disabled":            "Denne kontoen er deaktivert",
  };
  return messages[code] || "En feil oppstod. Prøv igjen";
}

/** Enkel e-postvalidering */
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** Tøm innloggingsskjema */
function clearLoginForm() {
  const e = document.getElementById("login-email");
  const p = document.getElementById("login-password");
  if (e) e.value = "";
  if (p) p.value = "";
}

/** Tøm registreringsskjema */
function clearRegisterForm() {
  ["reg-name", "reg-email", "reg-password"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });
}

/** Escape HTML for sikker rendering */
function escapeHTML(str) {
  if (!str) return "";
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* ── ENTER-TAST I INNLOGGINGSSKJEMA ──────────────────────────── */
document.addEventListener("DOMContentLoaded", () => {
  const loginEmail    = document.getElementById("login-email");
  const loginPassword = document.getElementById("login-password");
  const regPassword   = document.getElementById("reg-password");

  if (loginEmail)    loginEmail.addEventListener("keydown",    e => { if (e.key === "Enter") doLogin(); });
  if (loginPassword) loginPassword.addEventListener("keydown", e => { if (e.key === "Enter") doLogin(); });
  if (regPassword)   regPassword.addEventListener("keydown",   e => { if (e.key === "Enter") doRegister(); });
});