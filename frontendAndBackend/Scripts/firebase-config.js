/* ═══════════════════════════════════════════════════════════════
   RØYKEN VGS – DIGITALT BIBLIOTEK
   Firebase-konfigurasjon  |  firebase-config.js

   Erstatt verdiene i firebaseConfig med dine egne fra
   Firebase Console → Project Settings → Your apps → SDK setup
   ═══════════════════════════════════════════════════════════════ */

import { initializeApp }   from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth }         from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { getFirestore }    from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

/* ── DIN FIREBASE-KONFIGURASJON ──────────────────────────────────
   Gå til: https://console.firebase.google.com
   → Velg prosjekt → ⚙️ Prosjektinnstillinger → Dine apper
   → Legg til en nettapp → Kopier konfigurasjonsobjektet hit.
   ─────────────────────────────────────────────────────────────── */
const firebaseConfig = {
  apiKey: process.env.apiKey,
  authDomain: process.env.authDomain,
  projectId: process.env.projectId,
  storageBucket: process.env.storageBucket,
  messagingSenderId: process.env.messagingSenderId,
  appId: process.env.appId
};

/* ── INITIALISER FIREBASE ────────────────────────────────────── */
const app  = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db   = getFirestore(app);

/* ── EKSPORTER INSTANSER ─────────────────────────────────────── */
export { app, auth, db };


/* ═══════════════════════════════════════════════════════════════
   FIRESTORE SIKKERHETSREGLER  (lim inn i Firebase Console)

   Gå til: Firestore Database → Rules → Erstatt innholdet med:

rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    // ── Hjelpefunksjoner ──────────────────────────────────────
    function isLoggedIn()  { return request.auth != null; }
    function isOwner(uid)  { return request.auth.uid == uid; }
    function isAdmin() {
      return isLoggedIn() &&
        get(/databases/$(database)/documents/users/$(request.auth.uid)).data.isAdmin == true;
    }

    // ── Brukere ───────────────────────────────────────────────
    match /users/{userId} {
      allow read:   if isLoggedIn();
      allow create: if isLoggedIn() && isOwner(userId);
      allow update: if isOwner(userId) || isAdmin();
      allow delete: if isAdmin();
    }

    // ── Bøker ─────────────────────────────────────────────────
    match /books/{bookId} {
      allow read:   if true;
      allow create: if isLoggedIn();
      allow update: if isLoggedIn();
      allow delete: if isAdmin();
    }

    // ── Anmeldelser ───────────────────────────────────────────
    match /reviews/{reviewId} {
      allow read:   if true;
      allow create: if isLoggedIn();
      allow update: if isLoggedIn();
      allow delete: if isAdmin() ||
        (isLoggedIn() && isOwner(resource.data.userId));
    }

    // ── Rapporter ─────────────────────────────────────────────
    match /reports/{reportId} {
      allow read:   if isAdmin();
      allow create: if isLoggedIn();
      allow update: if isAdmin();
      allow delete: if isAdmin();
    }
  }
}
   ═══════════════════════════════════════════════════════════════ */