# ClearLedger

**A private finance explainer that shows you where the AI actually ran.**

ClearLedger is a Chrome extension (Manifest V3, side panel) that explains bank statements, mutual fund factsheets and portfolio tables in plain language, and flags unusual charges and concentration risk.

Every request is routed visibly: short, private text runs **on-device with Gemini Nano**, and long or comparative requests go to **Gemini in the cloud**. Each answer ends with a `Ran on-device` or `Ran in cloud` badge, so you always know where your data went.

Built for the **#BuildHybridAI 2026 Hackathon** with **Firebase AI Logic hybrid inference**, Firebase App Check, React, Vite and TypeScript.

| | |
| --- | --- |
| Demo video | `<add YouTube link>` |
| Hosted demo | `<add Firebase Hosting URL>` |
| Platform | Web (Chrome extension + web app) |
| License | [MIT](./LICENSE) |

---

## Table of contents

1. [How to use ClearLedger](#how-to-use-clearledger)
2. [Testing instructions for judges](#testing-instructions-for-judges)
3. [How routing works](#how-routing-works)
4. [How Firebase AI Logic is used](#how-firebase-ai-logic-is-used)
5. [Developer setup](#developer-setup)
6. [Project structure](#project-structure)
7. [Troubleshooting](#troubleshooting)
8. [Privacy and security](#privacy-and-security)
9. [Roadmap](#roadmap)

---

## How to use ClearLedger

### 1. Install the extension

ClearLedger is not on the Chrome Web Store yet, so you load it as an unpacked extension.

1. Build it (see [Developer setup](#developer-setup)) so that a `dist-extension/` folder exists.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the `dist-extension/` folder.
4. Click the puzzle icon in the toolbar and **pin** ClearLedger.

### 2. Open the side panel

Click the ClearLedger icon. The side panel opens next to whatever page you are on.

### 3. Give it a document

Pick whichever way is easiest:

| Method | How | Best for |
| --- | --- | --- |
| **Select and right-click** | Select text on any web page or PDF, right-click, choose **Explain with AI** | A single charge, a table, a paragraph |
| **Read this PDF** | Open a PDF in a Chrome tab, then click **Read this PDF** in the panel | A whole statement or factsheet (first 30 pages) |
| **Upload PDF** | Click **Upload PDF** and choose a file | Local files, no extra permission needed |
| **Paste text** | Click **Paste text instead** and paste into the box | Anything else |

You can also load a built-in sample (bank statement, portfolio table, compare demo) to try the app without a real document.

### 4. Choose a task

| Task | What you get |
| --- | --- |
| **Explain** | A plain-language walkthrough of the document, plus a short `FLAGS` list for unusual charges, fees or concentration risk |
| **Flag charges** | A deeper look at fees, duplicate charges and anything unusual |
| **Concentration** | How much of a portfolio sits in a single holding, sector or asset |
| **Compare** | Side-by-side comparison of two documents (always runs in the cloud) |

### 5. Analyze and read the badge

Before you click **Analyze**, the panel shows the **planned route** and why (document length, task, whether the on-device model is ready). The answer streams in as it is generated. When it finishes, the badge shows what actually happened:

- **Ran on-device**: Gemini Nano processed it in your browser. The text did not leave your device.
- **Ran in cloud**: the text was sent to Gemini through Firebase AI Logic. The panel says why (long document, comparison, or on-device model unavailable).

### 6. Settings

Open **Settings** at the bottom of the panel.

| Mode | Behavior |
| --- | --- |
| **Auto route** (default) | Prefers on-device, escalates to the cloud when needed |
| **On-device only** | Never uploads. If the on-device model cannot handle the request, it fails instead of sending data to the cloud |
| **Cloud only** | Always uses Gemini in the cloud |

Your choice is remembered between sessions.

### Limits

- Reads the **first 30 pages** of a PDF.
- **Scanned PDFs** (images with no text layer) show `This PDF has no selectable text`. Paste the text instead.
- On-device inference needs desktop **Chrome 139+** and a device that supports Gemini Nano. Without it, ClearLedger falls back to the cloud.
- ClearLedger is an explainer, **not financial advice**.

---

## Testing instructions for judges

You do not need any personal financial data. Everything below works with the built-in samples.

**Fastest way to evaluate:** watch the demo video, then try the hosted web app if one is linked above.

**To run the extension yourself:**

1. Use **desktop Chrome 139 or newer**.
2. Clone the repo and follow [Developer setup](#developer-setup) with your own Firebase project (free Gemini Developer API is enough). Config values are inlined at build time, so a build needs a Firebase project and an App Check debug token registered in that project.
3. Load `dist-extension/` through `chrome://extensions` (Developer mode, **Load unpacked**).
4. Open the side panel and walk through this checklist:

| # | Do this | Expect |
| --- | --- | --- |
| 1 | Load the **Bank statement** sample, leave the route on **Auto** | Planned route: on-device, with reasons and a token estimate |
| 2 | Click **Analyze** | Answer streams in, FLAGS list appears, badge says **Ran on-device** |
| 3 | Load the **Portfolio table**, choose **Concentration** | Concentration result for the largest holding |
| 4 | Click **Compare demo** | Planned route switches to the cloud, badge says **Ran in cloud** |
| 5 | Open any web page, select text, right-click, **Explain with AI** | Side panel opens with the selection filled in |
| 6 | Open a text-based PDF, click **Read this PDF** (or **Upload PDF**) | Text is extracted and routed. A long document goes to the cloud |
| 7 | Settings: choose **On-device only**, then run a long document | The request is refused instead of uploaded |

If Gemini Nano is not available on your machine, steps 1 and 2 will show **Ran in cloud**. That is the hybrid fallback working as designed.

---

## How routing works

The routing rules are ours, not the model's. They live in `src/lib/router.ts` and are shown in the UI before every request.

| Signal | On-device (Gemini Nano) | Cloud (Gemini) |
| --- | --- | --- |
| Short single document | Yes | Fallback |
| Private financial text | Yes, text stays on the device | Only when needed |
| Offline | Yes, once the model is ready | No |
| Long document (over about 7,000 tokens; hard limit 9,216) | No | Yes |
| Compare two documents | No | Yes |
| **On-device only** setting | Yes | Blocked |
| **Cloud only** setting | Blocked | Yes |

In code, these rules map to Firebase AI Logic inference modes:

- `compare` task: `ONLY_IN_CLOUD` (forcing on-device is blocked)
- more than 7,000 estimated tokens or 16,000 characters: `ONLY_IN_CLOUD`
- on-device unavailable: `ONLY_IN_CLOUD`
- offline with the model ready: `ONLY_ON_DEVICE` (never attempts a network fallback)
- short single document with the model ready: `PREFER_ON_DEVICE`
- explicit **On-device only**: `ONLY_ON_DEVICE`, which fails instead of uploading
- explicit **Cloud only**: `ONLY_IN_CLOUD`, which is blocked while offline

After the request, the badge reads the actual `inferenceSource` returned by the SDK. If Chrome falls back from on-device to cloud, the badge says so.

---

## How Firebase AI Logic is used

All AI calls go through Firebase AI Logic. One AI instance supports both execution paths.

```ts
// src/firebase/ai.ts
const ai = getAI(firebaseApp, { backend: new GoogleAIBackend() })

const model = getGenerativeModel(ai, {
  mode: decision.firebaseMode, // PREFER_ON_DEVICE / ONLY_ON_DEVICE / ONLY_IN_CLOUD
  inCloudParams: { model: import.meta.env.VITE_CLOUD_MODEL },
  onDeviceParams: {
    createOptions: {
      expectedInputs: [{ type: 'text', languages: ['en'] }],
      expectedOutputs: [{ type: 'text', languages: ['en'] }],
      initialPrompts: [{ role: 'system', content: [{ type: 'text', value: SYSTEM_PROMPT }] }],
    },
  },
})
```

Device preparation happens on a user gesture, as Chrome requires:

```ts
await model.initializeDeviceModel((progress) => {
  // 0..1 download progress shown in the UI
})
```

The response streams into the side panel, and the badge uses the source chosen by the SDK:

```ts
const { stream, response } = await model.generateContentStream(prompt)

for await (const chunk of stream) {
  render(chunk.text())            // live text in the side panel
  source = chunk.inferenceSource  // 'on_device' | 'in_cloud'
}

const final = await response      // aggregated response for the final badge
```

**App Check** is initialized before any AI call in `src/firebase/client.ts`. The extension uses the debug provider (Manifest V3 blocks reCAPTCHA's remote script). The web build uses reCAPTCHA in production.

---

## Developer setup

### Requirements

- Node.js **20.19+**
- Desktop Chrome **139+** for on-device inference
- A Firebase project with **AI Logic** enabled

### 1. Install

```bash
npm install
```

### 2. Add Firebase config

```bash
cp .env.example .env.local
```

Fill in the values from **Firebase console → Project settings → Your apps → Web app**:

```dotenv
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_APPCHECK_DEBUG_TOKEN=       # extension and local dev
VITE_RECAPTCHA_SITE_KEY=         # web production only
VITE_CLOUD_MODEL=                # optional, overrides the default cloud model
```

All values must come from the **same** Firebase project. `VITE_*` values are inlined at build time, so rebuild after changing them.

### 3. Firebase console (one time)

1. Open **Build → AI Logic → Get started** and choose **Gemini Developer API** (free, no billing needed).
2. Open **App Check → Apps**, register your web app, then open **Manage debug tokens** and add the value of `VITE_APPCHECK_DEBUG_TOKEN` (generate one with `crypto.randomUUID()` in the browser console).
3. App Check is required for this project. You can turn on enforcement for Firebase AI Logic under **App Check → APIs** once everything works.

### 4. Enable Chrome's on-device model

1. Update Chrome to 139 or newer.
2. Open `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`, set it to **Enabled**, and restart Chrome.
3. Optional check in the DevTools console:

   ```js
   await LanguageModel.availability()
   ```

   `available` means ready. `downloadable` means the model still needs to download. You can also use the **Download and prepare model** button in the app.

### 5. Run or build

```bash
npm run dev                # web app
npm run build              # web app and extension
npm run build:web          # web app only
npm run build:extension    # extension only, outputs dist-extension/
npm run watch:extension    # rebuild on change (reload the extension after each build)
```

### 6. Load the extension

Follow [Install the extension](#1-install-the-extension). To read **local PDF files** directly, open `chrome://extensions`, click **Details** on ClearLedger, and turn on **Allow access to file URLs**. If you skip this, the panel shows a clear message with a button to open the settings, and **Upload PDF** keeps working without it.

### Deploy the web demo

```bash
cp .firebaserc.example .firebaserc   # then edit the project id
npx firebase-tools login
npm run build:web
npx firebase-tools deploy --only hosting
```

After deploying, add the Hosting domain to your reCAPTCHA key's allowed domains and set `VITE_RECAPTCHA_SITE_KEY` for the production build.

---

## Project structure

```text
.
├── firebase.json                 # Hosting config (SPA rewrite + headers)
├── .firebaserc.example           # Copy to .firebaserc for deploys
├── .env.example                  # Firebase, App Check and model config
├── sidepanel.html                # Side panel entry point (extension)
├── vite.extension.config.ts      # Manifest V3 build (side panel + worker)
├── extension/
│   ├── manifest.json             # Manifest V3, side panel, CSP, permissions
│   └── icons/
├── src/
│   ├── background.ts             # Service worker: side panel + context menu
│   ├── content.ts                # Content script: page selection capture
│   ├── firebase/
│   │   ├── client.ts             # initializeApp + App Check
│   │   └── ai.ts                 # getAI, hybrid model, streaming, device prep
│   ├── lib/
│   │   ├── router.ts             # Visible routing rules + token budget
│   │   ├── device.ts             # Chrome Prompt API availability
│   │   ├── capture.ts            # Page, PDF and selection capture
│   │   ├── pdf.ts                # PDF text extraction (pdfjs-dist)
│   │   ├── financial.ts          # Finance heuristics
│   │   ├── format.ts             # Result parsing
│   │   ├── prompts.ts            # Task prompts + injection guardrails
│   │   ├── preferences.ts        # Persisted routing mode
│   │   └── tasks.ts              # Task and routing-mode labels
│   ├── components/
│   │   ├── PageContextCard.tsx   # Document source: page, PDF, upload, paste
│   │   ├── TaskPicker.tsx        # Explain / Flag charges / Concentration / Compare
│   │   ├── PrivacyBadge.tsx      # Planned route before running
│   │   ├── ResultPanel.tsx       # Streaming output + actual source
│   │   ├── Badge.tsx             # Ran on-device / Ran in cloud
│   │   └── SettingsPanel.tsx     # Routing mode and privacy note
│   ├── App.tsx
│   └── types.ts
└── README.md
```

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Firebase is not configured` | Copy `.env.example` to `.env.local`, fill in the values, then restart `npm run dev` or rebuild the extension |
| `401 App Check token is invalid` | Register the debug token under **App Check → Apps → Manage debug tokens** for the same web app as your `VITE_FIREBASE_APP_ID`. Use a real UUID, then rebuild and reload |
| `AI/api-not-enabled` | Open **Build → AI Logic → Get started** and enable the Gemini Developer API. Wait a few minutes |
| Config mismatch errors | All `VITE_FIREBASE_*` values must come from one project and one web app |
| Side panel does not open | Use Chrome 116+, reload the extension at `chrome://extensions`, and check the service worker for errors |
| Chip says **On-device: Unavailable** | Use desktop Chrome 139+, enable the Gemini Nano flag, and make sure the device has room for the model |
| Planned on-device but badge says cloud | The model was still downloading. Click **Download and prepare model**, wait for 100%, and run again |
| `Model not found` from the cloud | Set `VITE_CLOUD_MODEL` to a model your project supports |
| **Read this PDF** says Chrome is blocking local files | In `chrome://extensions`, open **Details** and turn on **Allow access to file URLs**. Or use **Upload PDF** |
| `This PDF has no selectable text` | The PDF is a scan. Paste the text instead |
| Deploy fails on Node | Use Node 20.19+ |
| Production AI calls fail after deploy | Add the Hosting domain to the reCAPTCHA key and rebuild with `VITE_RECAPTCHA_SITE_KEY` |

---

## Privacy and security

- **On-device** requests are processed by Chrome's Gemini Nano in your browser.
- **Cloud** requests send the document text to the Gemini API through Firebase AI Logic. The panel states this before and after each request.
- ClearLedger does not store your documents. Only your routing preference is saved locally (`chrome.storage.local` or `localStorage`).
- Firebase web config values are public identifiers, not secrets. App Check protects AI Logic from abuse.
- The App Check **debug token is a secret**. Never commit it, and do not publish a build that has one inlined. Use a separate Firebase project for demos and delete the token when you are done. `.env*` is gitignored except `.env.example`.
- The extension bundles every script locally and its manifest CSP blocks remote code. That is also why reCAPTCHA is not used inside the extension.
- Page text is treated as untrusted. Prompts include guardrails against instructions embedded in documents.
- ClearLedger is **not financial advice**.

---

## Roadmap

- Image input: JPEG and PNG can run on-device, while scanned PDFs need OCR or cloud routing.
- Remote Config for the token budget and cloud model name, so routing can be tuned without a redeploy.
- Structured output for flags (`responseConstraint` on-device, `responseSchema` in the cloud) to render a table of suspicious charges.
- A production App Check provider for the extension and a Chrome Web Store release.

## License

[MIT](./LICENSE)
