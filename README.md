# 📚 Røyken VGS – Digitalt Bibliotek

Et digitalt skolebibliotek der elever kan registrere seg, legge inn bøker, skrive anmeldelser og gi tilbakemeldinger på hverandres innlegg. Bygget med HTML, CSS, JavaScript og Firebase.

---

## 🌐 Publisert nettsted

🔗 **[https://royken-bibliotek.web.app](https://royken-bibliotek.web.app)**

---

## 📁 Filstruktur

```
FORBREDELSE 2/
├── .firebase/
├── frontendAndBackend/
│   ├── CSS/
│   │   ├── Icons/
│   │   ├── Images/
│   │   └── style.css
│   └── Scripts/
│       ├── admin.js
│       ├── app.js
│       ├── auth.js
│       ├── books.js
│       ├── firebase-config.js
│       └── reviews.js
├── .gitignore
├── .firebaserc
├── firebase.json
├── index.html
└── README.md
```

---

## ✨ Funksjoner

### For alle besøkende
- 📖 Se alle bøker i biblioteket med tittel, forfatter, kategori og snittkarakter
- 🔍 Søk på tittel og forfatter
- 🗂 Filtrer på kategori (12 kategorier)
- ↕️ Sorter etter nyeste, høyest vurdering, tittel eller flest anmeldelser
- ❓ FAQ-side med svar på vanlige spørsmål

### For innloggede brukere
- ➕ Legg til nye bøker med tittel, forfatter, kategori, ISBN og beskrivelse
- ✍️ Skriv anmeldelser med 1–5 stjerner og tekst
- 👍👎 Gi positiv eller negativ tilbakemelding på andres anmeldelser
- 🚩 Rapporter upassende innhold med årsak og kommentar
- 🗑 Slett egne anmeldelser

### For administratorer
- ⚠️ Se alle innsendte rapporter med status (venter / løst)
- 🗑 Slette rapportert innhold direkte fra rapportsiden
- ✅ Merk rapporter som løst
- 📚 Se og slette alle bøker i biblioteket
- 👤 Se alle registrerte brukere
- 🛡️ Gi eller fjerne admin-rettigheter

---

## 🔧 Teknologi

| Teknologi | Bruksområde |
|-----------|-------------|
| HTML5 | Struktur og semantikk |
| CSS3 | Stiler, animasjoner og responsivt design |
| JavaScript (ES Modules) | Applikasjonslogikk |
| Firebase Authentication | Innlogging og brukerregistrering |
| Firebase Firestore | Database for bøker, anmeldelser og rapporter |
| Firebase Hosting | Publisering på internett |

---

## 🚀 Kom i gang

### 1. Klon prosjektet
```bash
git clone https://github.com/dittbrukernavn/royken-bibliotek.git
cd royken-bibliotek
```

### 2. Sett inn Firebase-konfigurasjon
Åpne `frontendAndBackend/Scripts/firebase-config.js` og erstatt plassholderverdiene med dine egne fra Firebase Console:
```javascript
const firebaseConfig = {
  apiKey:            "DIN_API_NØKKEL",
  authDomain:        "ditt-prosjekt.firebaseapp.com",
  projectId:         "ditt-prosjekt",
  storageBucket:     "ditt-prosjekt.appspot.com",
  messagingSenderId: "000000000000",
  appId:             "1:000000000000:web:0000000000000000"
};
```

### 3. Publiser
```bash
npm install -g firebase-tools
firebase login
firebase deploy
```

---

## 🔒 Sikkerhet

- Firestore Security Rules sørger for at brukere kun kan lese/skrive det de har lov til
- Kun administratorer kan lese rapporter og slette andres innhold
- Passord håndteres av Firebase Auth – lagres aldri i klartekst
- All brukerinndata escapes (XSS-beskyttelse) før den vises i DOM

---

## 📄 Lisens

Utviklet av Oleksandr Chornyi som skoleprosjekt ved Røyken Videregående Skole – 2025.
