# ClearLedger

**A private finance explainer that shows you where the AI actually ran.**

Paste a bank statement, mutual fund factsheet, or portfolio table. ClearLedger
decides visibly whether the request stays on your device with **Gemini Nano**
or goes to **Gemini in the cloud** — and labels the result with a
`Ran on-device` / `Ran in cloud` badge.

Built with **Firebase AI Logic hybrid inference**, Firebase App Check, React,
Vite, and TypeScript.

> Short, private text runs on-device. Long, comparative, or heavy requests
> escalate to the cloud. The data boundary is the product.

---

## Why this is a hybrid app

Financial documents are sensitive. Most explainer requests are also short and
single-turn — exactly what an on-device model handles well. ClearLedger makes
that trade-off explicit instead of hiding it:

| Signal | On-device (Gemini Nano) | Cloud (Gemini) |
| --- | --- | --- |
| Short single document | ✅ | fallback |
| Private financial text | ✅ text never leaves the device | — |
| Offline | ✅ once the model is ready | ❌ |
| Long document (> ~7,000 tokens) | ❌ hard limit 9,216 | ✅ |
| Compare two documents | ❌ | ✅ |
| Explicit "Cloud only" mode | — | ✅ |

The UI shows the **planned** route before you click Analyze, then the
**actual** route from `response.inferenceSource` after the request. If Chrome
falls back from on-device to cloud, the badge says so and explains why.

---

## Quick start

### 1. Requirements

- Node.js **20.19+**
- Chrome **139+ on desktop** for on-device inference
- A Firebase project with **AI Logic** enabled

### 2. Install

```bash
npm install
```

### 3. Add Firebase config

```bash
cp .env.example .env.local
```

Fill in the values from **Firebase console → Project settings → Your apps →
Web app → SDK setup and configuration**:

```dotenv
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
VITE_FIREBASE_MEASUREMENT_ID=...   # optional
```

### 4. Enable Chrome's on-device model

1. Update Chrome to version 139 or newer.
2. Open `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` and set
   it to **Enabled**.
3. Restart Chrome.
4. Optional: open DevTools → Console and run:

   ```js
   await LanguageModel.availability()
   ```

   `available` means you are ready. `downloadable` means the model exists for
   this device but has not downloaded yet. You can also use the **Download and
   prepare model** button inside the app.

### 5. Run

```bash
npm run dev
```

Open the local URL, load a sample, and click **Analyze document**.

### 6. Chrome extension (Manifest V3)

The same React app also builds as a Chrome extension whose main UI is a side
panel. Everything is bundled locally and the manifest CSP forbids remote
scripts. `npm run build` builds both the web app and the extension; use
`npm run build:extension` for the extension alone.

```bash
npm run build:extension
```

1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select the generated `dist-extension/` folder.
3. Pin the extension and click its toolbar icon. The ClearLedger side panel
   opens on any page.

The background service worker (`src/background.ts`) configures the toolbar
action to open the side panel and registers the **Explain with AI** context
menu. Select text on any page, right-click, and choose **Explain with AI** to
open the side panel with that selection in the document box. Selections on PDFs
work through the same menu because Chrome's built-in PDF viewer blocks content
scripts; the selection text comes from `chrome.contextMenus.onClicked`.

When the active tab is a PDF, the side panel also offers **Read this PDF**. It
fetches the file, extracts selectable text from the first 30 pages with
`pdfjs-dist`, and passes the result through the normal routing decision. Local
PDFs need **Allow access to file URLs** enabled for the extension. If Chrome
blocks the file, the panel shows the real permission error and a link to the
extension settings; **Upload PDF** works without that permission. A scanned PDF
with no text layer shows `This PDF has no selectable text`.

To iterate, run `npm run watch:extension` and reload the unpacked extension
after each rebuild.

Extension notes:

- `VITE_*` values are inlined at build time. Rebuild after changing
  `.env.local`.
- reCAPTCHA v3 injects a remote script, which Manifest V3 blocks. The
  extension therefore uses the App Check **debug provider** when
  `VITE_APPCHECK_DEBUG_TOKEN` is set. Without it, App Check is off and the UI
  shows a warning. Register the token in Firebase console → App Check →
  Manage debug tokens. Do not publish a build with a debug token inlined; use
  a production App Check provider or a separate Firebase app for the extension.
- If your Firebase API key is restricted by HTTP referrers, allow the
  extension origin or use a separate key for the extension build.
- Cloud calls still need the network; on-device Gemini Nano works offline
  once the model is ready.
- Responses stream into the side panel as they are generated. The badge reads
  “Running on-device” or “Running in cloud” during the stream, then “Ran
  on-device” or “Ran in cloud”.
- The routing mode persists in `chrome.storage.local` (or `localStorage` on the
  web), so the side panel reopens with your last choice.

---

## Firebase setup (one-time console work)

1. **Create a Firebase project** and add a **Web app**. Copy the config into
   `.env.local`.
2. Open **AI Services → AI Logic → Get started** and follow the workflow.
3. Choose the **Gemini Developer API** provider (fastest, no billing required
   to start). The app initializes `GoogleAIBackend` in
   `src/firebase/ai.ts`. If you later switch to the Agent Platform Gemini API
   (formerly Vertex AI), swap in `AgentPlatformBackend` there.
4. The AI Logic workflow automatically **enforces App Check** for AI Logic.
5. In **Security → App Check → APIs**, confirm the Firebase AI Logic row says
   **Enforced**.
6. Register an App Check provider:
   - **Local development:** use the debug token (below).
   - **Production:** register your web app with **reCAPTCHA v3**, create
     a score-based site key, add your Hosting domains, and put the key in
     `VITE_RECAPTCHA_SITE_KEY`.

### App Check debug token (local)

This app uses the App Check debug provider automatically in development
(`import.meta.env.DEV`). Set `VITE_APPCHECK_DEBUG_TOKEN` to pin a specific
local token. The Chrome extension always uses the debug provider when a token
is configured, because Manifest V3 blocks reCAPTCHA's remote script.

1. Run `npm run dev` and open the app.
2. Open DevTools → Console. Look for:

   ```text
   AppCheck debug token: "123a4567-b89c-12d3-e456-789012345678"
   ```

3. In Firebase console → **Security → App Check → Apps**, open the overflow
   menu for your web app → **Manage debug tokens** → add that token.
4. Reload the page and run an analysis.

To reuse a fixed token, set `VITE_APPCHECK_DEBUG_TOKEN` in `.env.local` and
register the same value. **Never commit a real debug token** or ship it in a
production build.

---

## Deploy the demo

```bash
cp .firebaserc.example .firebaserc   # then edit the project id
npx firebase-tools login
npm run build:web                    # reads .env.local / .env.production
npx firebase-tools deploy --only hosting
```

Or:

```bash
npm run deploy
```

Publish the public repo:

```bash
git init
git add .
git commit -m "ClearLedger: Firebase AI Logic hybrid finance explainer"
git branch -M main
git remote add origin git@github.com:<you>/clearledger.git
git push -u origin main
```

After deploying:

1. Add the Hosting domain (for example `your-project.web.app`) to your
   reCAPTCHA v3 key's allowed domains.
2. Confirm App Check is enforced for AI Logic and that the production build has
   `VITE_RECAPTCHA_SITE_KEY` set.
3. Rebuild and redeploy if you changed env values — Vite inlines `VITE_*` at
   build time.

---

## How Firebase AI Logic is used

This is the part to describe in the written submission.

**One AI instance, two possible execution paths:**

```ts
// src/firebase/ai.ts
const ai = getAI(firebaseApp, { backend: new GoogleAIBackend() })

const model = getGenerativeModel(ai, {
  mode: decision.firebaseMode, // PREFER_ON_DEVICE / ONLY_ON_DEVICE / ONLY_IN_CLOUD
  inCloudParams: { model: 'gemini-3.8-flash' },
  onDeviceParams: {
    createOptions: {
      expectedInputs: [{ type: 'text', languages: ['en'] }],
      expectedOutputs: [{ type: 'text', languages: ['en'] }],
      initialPrompts: [{ role: 'system', content: [{ type: 'text', value: SYSTEM_PROMPT }] }],
    },
  },
})
```

**Device preparation happens on a user gesture**, as Chrome requires:

```ts
// Inside the Analyze / Prepare button handler
await model.initializeDeviceModel((progress) => {
  // 0..1 download progress
})
```

**The response streams into the side panel, and the badge reads the actual
source chosen by the SDK:**

```ts
const { stream, response } = await model.generateContentStream(prompt)

for await (const chunk of stream) {
  render(chunk.text())            // live text in the side panel
  source = chunk.inferenceSource  // 'on_device' | 'in_cloud'
}

const final = await response      // aggregated response for the final badge
```

The **Explain** task returns both the plain-language walkthrough and a short
`FLAGS` bullet list for unusual charges, fees, or concentration risk. The
dedicated **Flag charges** and **Concentration** tasks go deeper.

**Routing is our logic, not the model's.** It lives in `src/lib/router.ts`:

- `compare` task → `ONLY_IN_CLOUD` (forcing on-device is blocked)
- estimated tokens > 7,000 (or > 16,000 chars) → `ONLY_IN_CLOUD`
- on-device unavailable → `ONLY_IN_CLOUD`
- offline + model ready → `ONLY_ON_DEVICE` (never attempts a network fallback)
- short single document + model ready → `PREFER_ON_DEVICE`
- explicit **On-device only** → `ONLY_ON_DEVICE`; fails instead of uploading
- explicit **Cloud only** → `ONLY_IN_CLOUD`; blocked while offline

**App Check** is initialized before AI calls in `src/firebase/client.ts`
(debug provider locally and in the extension when a debug token is set,
reCAPTCHA v3 on the web in production).

---

## Project structure

```text
.
├── firebase.json                 # Hosting config (SPA rewrite + headers)
├── .firebaserc.example           # Copy to .firebaserc for deploys
├── .env.example                  # Firebase + App Check + model config
├── sidepanel.html                # Side panel entry point (extension)
├── vite.extension.config.ts      # Manifest V3 build (side panel + worker)
├── extension/
│   ├── manifest.json             # Manifest V3, side panel, CSP, permissions
│   └── icons/                    # Toolbar + extension icons
├── src/
│   ├── background.ts             # Service worker (side panel + context menu)
│   ├── content.ts                # Content script (captures page selection)
│   ├── firebase/
│   │   ├── client.ts             # initializeApp + App Check
│   │   └── ai.ts                 # getAI, hybrid model, streaming analyze, prepare
│   ├── lib/
│   │   ├── extension.ts          # extension message/storage constants
│   │   ├── preferences.ts        # persisted routing mode (chrome.storage/localStorage)
│   │   ├── router.ts             # visible routing rules + token budget
│   │   ├── device.ts             # Chrome Prompt API availability
│   │   ├── capture.ts            # page/PDF/selection capture
│   │   ├── pdf.ts                # PDF text extraction
│   │   ├── financial.ts          # finance heuristics
│   │   ├── format.ts             # result parsing
│   │   ├── prompts.ts            # task prompts + injection guardrails
│   │   └── tasks.ts              # task and routing-mode labels
│   ├── components/
│   │   ├── PageContextCard.tsx   # captured page or manual input
│   │   ├── TaskPicker.tsx        # explain / flag charges / concentration / compare
│   │   ├── PrivacyBadge.tsx      # planned route before running
│   │   ├── ResultPanel.tsx       # streaming output + actual source
│   │   ├── Badge.tsx             # Ran on-device / Ran in cloud
│   │   ├── SettingsPanel.tsx     # route, force on-device toggle, privacy note
│   │   └── icons.tsx
│   ├── App.tsx                   # UI + state + handlers
│   └── types.ts
└── README.md
```

---

## Demo script (≤ 3 minutes)

1. **0:00–0:20** — "Financial documents are sensitive. Most AI tools upload
   everything. ClearLedger decides visibly."
2. **0:20–0:50** — Show the on-device chip as **Ready**. Load the **Bank
   statement** sample. The preview says **Planned: on-device** with reasons and
   token count. Click **Analyze**. Show the green **Ran on-device** badge.
3. **0:50–1:20** — Open DevTools → Network, set **Offline**, run again. Point
   out that it still works and the badge is still on-device.
4. **1:20–1:45** — Run **Concentration** on the **Portfolio table**; show the
   33% Nvidia concentration result.
5. **1:45–2:15** — Click **Compare demo**. The preview switches to **Planned:
   in the cloud** because two documents exceed the on-device budget. Run it and
   show the amber **Ran in cloud** badge.
6. **2:15–2:45** — Show `src/firebase/ai.ts` and `src/lib/router.ts`: one
   `getAI` instance, `InferenceMode`, `initializeDeviceModel`, and
   `response.inferenceSource`. Mention App Check.
7. **2:45–3:00** — Close on the principle: "Private stays private. Heavy work
   escalates. And the UI always tells you which happened."

---

## Submission checklist

- [x] Firebase AI Logic is called in code (`src/firebase/ai.ts`)
- [x] Hybrid routing with `InferenceMode` and on-device/cloud badge
- [x] Streaming responses rendered live in the side panel
- [x] Explain output includes flags for unusual charges or concentration risk
- [x] App Check wired for local debug and production reCAPTCHA v3
- [x] Chrome extension (Manifest V3) with side panel and service worker
- [x] Context menu + content script send page selections to the side panel
- [x] Settings persist across reloads, with a force on-device toggle and privacy note
- [x] All extension scripts bundled locally; no remote code
- [x] Visible open-source license (`LICENSE`, MIT)
- [x] README with setup, architecture, and AI Logic description
- [x] Hosting config for a public demo URL (`firebase.json`)
- [ ] Record the ≤ 3-minute YouTube demo (use the script above)
- [ ] Add the deployed URL and video link here

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Firebase is not configured` | Copy `.env.example` to `.env.local`, fill the values, then restart `npm run dev` or rebuild the extension |
| App Check / permission errors | Register the debug token under App Check → Apps → Manage debug tokens, then reload. In the extension, set `VITE_APPCHECK_DEBUG_TOKEN` and rebuild. |
| Extension side panel does not open | Use Chrome 116+, reload the unpacked extension at `chrome://extensions`, and check the service worker for errors |
| Chip says **On-device: Unavailable** | Use Chrome 139+ on desktop, enable the Gemini Nano flag, and make sure the device has storage for the model |
| Planned on-device but badge says cloud | The model was still downloading. Click **Download and prepare model**, wait for 100%, run again |
| `Model not found` from the cloud | Set `VITE_CLOUD_MODEL` to a model your project supports (default: `gemini-3.8-flash`) |
| Deploy fails on Node | Use Node 20.19+ (Vite 8 requirement) |
| Production AI calls fail after deploy | Add the Hosting domain to reCAPTCHA v3 and rebuild with `VITE_RECAPTCHA_SITE_KEY` |

---

## Security and privacy notes

- Firebase web config is public; it is not a secret. App Check protects AI
  Logic from abuse.
- The App Check **debug token** is a local development secret. Do not commit
  it. `.env*` is gitignored except `.env.example`.
- On-device requests are processed by Chrome's Gemini Nano in the browser.
- Cloud requests send the document text to the Gemini API. The UI states this
  before and after the request.
- The Chrome extension bundles every script; its manifest CSP blocks remote
  code. reCAPTCHA v3 is intentionally not used inside the extension.
- Nothing is persisted. State lives in memory for the page.
- Not financial advice.

---

## Next steps

Good additions after the setup is verified:

- Image/PDF input: JPEG/PNG can run on-device (`inlineData` parts); PDFs should
  route to the cloud. The AI service already takes a prompt string, so extend
  it to accept `Part[]`.
- Remote Config for the token budget and cloud model name, so routing can be
  tuned without a redeploy.
- Structured output for flags (`responseConstraint` on-device,
  `responseSchema` in-cloud) to render a table of suspicious charges.

## License

[MIT](./LICENSE)
