import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import { PageContextCard } from './components/PageContextCard'
import { PrivacyBadge } from './components/PrivacyBadge'
import { ResultPanel } from './components/ResultPanel'
import { SettingsPanel } from './components/SettingsPanel'
import { TaskPicker } from './components/TaskPicker'
import {
  AlertIcon,
  InfoIcon,
  SettingsIcon,
  ShieldIcon,
  SparkIcon,
} from './components/icons'
import { analyzeDocument, prepareDeviceModel } from './firebase/ai'
import {
  cloudModel,
  getAppCheckMode,
  isFirebaseConfigured,
} from './firebase/client'
import {
  captureActiveTab,
  capturePdfTab,
  detectPdfTab,
  toCapturedDocument,
} from './lib/capture'
import { getDeviceStatus } from './lib/device'
import {
  isExtensionRuntime,
  isPendingPage,
  isPendingSelection,
  PENDING_PAGE_KEY,
  PENDING_SELECTION_KEY,
} from './lib/extension'
import { analyzeFinancial } from './lib/financial'
import { extractPdfFromFile } from './lib/pdf'
import { loadRoutingMode, saveRoutingMode } from './lib/preferences'
import { buildPrompt } from './lib/prompts'
import { routeRequest } from './lib/router'
import { taskById } from './lib/tasks'
import type {
  AppCheckMode,
  CaptureState,
  DeviceStatus,
  RoutingMode,
  RunState,
  TaskId,
} from './types'

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}

function App() {
  const [capture, setCapture] = useState<CaptureState>(
    isExtensionRuntime ? { status: 'capturing' } : { status: 'idle' },
  )
  const [manualMode, setManualMode] = useState(!isExtensionRuntime)
  const [manualText, setManualText] = useState('')
  const [secondary, setSecondary] = useState('')
  const [task, setTask] = useState<TaskId>('explain')
  const [mode, setMode] = useState<RoutingMode>('auto')
  const [device, setDevice] = useState<DeviceStatus>({
    state: 'checking',
    detail: 'Checking Chrome’s on-device model…',
  })
  const [online, setOnline] = useState(() => navigator.onLine)
  const [run, setRun] = useState<RunState>({ status: 'idle' })
  const [preparing, setPreparing] = useState(false)
  const [prepareProgress, setPrepareProgress] = useState<number | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [pdfTab, setPdfTab] = useState(false)
  const [readingPdf, setReadingPdf] = useState(false)
  const captureSeq = useRef(0)
  const runSeq = useRef(0)
  const modeTouched = useRef(false)

  const appCheckMode: AppCheckMode = getAppCheckMode()

  const refreshDevice = useCallback(async () => {
    const status = await getDeviceStatus()
    setDevice(status)
  }, [])

  useEffect(() => {
    let active = true
    getDeviceStatus().then((status) => {
      if (active) setDevice(status)
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    loadRoutingMode().then((saved) => {
      if (active && saved && !modeTouched.current) setMode(saved)
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  const captureCurrentPage = useCallback(async () => {
    if (!isExtensionRuntime) return
    const seq = captureSeq.current + 1
    captureSeq.current = seq
    runSeq.current += 1
    setReadingPdf(false)
    setManualMode(false)
    setCapture({ status: 'capturing' })
    try {
      const document = await captureActiveTab()
      if (seq !== captureSeq.current) return
      setCapture({ status: 'ready', document })
      setPdfTab(document.source === 'pdf')
      setManualMode(false)
      setTask(document.suggestedTask)
      setRun({ status: 'idle' })
    } catch (error) {
      if (seq !== captureSeq.current) return
      const message = errorMessage(error)
      setCapture({ status: 'error', message })
      if (/pdf/i.test(message)) setPdfTab(true)
    }
  }, [])

  const readCurrentPdf = useCallback(async () => {
    if (!isExtensionRuntime) return
    const seq = captureSeq.current + 1
    captureSeq.current = seq
    runSeq.current += 1
    setReadingPdf(true)
    setCapture({ status: 'capturing' })
    try {
      const document = await capturePdfTab()
      if (seq !== captureSeq.current) return
      setCapture({ status: 'ready', document })
      setPdfTab(true)
      setManualMode(false)
      setTask(document.suggestedTask)
      setRun({ status: 'idle' })
    } catch (error) {
      if (seq !== captureSeq.current) return
      setCapture({ status: 'error', message: errorMessage(error) })
    } finally {
      if (seq === captureSeq.current) setReadingPdf(false)
    }
  }, [])

  const readPdfFile = useCallback(async (file: File) => {
    const seq = captureSeq.current + 1
    captureSeq.current = seq
    runSeq.current += 1
    setReadingPdf(true)
    setCapture({ status: 'capturing' })
    try {
      const text = await extractPdfFromFile(file)
      if (seq !== captureSeq.current) return
      const document = toCapturedDocument(
        { title: file.name || 'Uploaded PDF', url: '', text },
        'pdf',
      )
      setCapture({ status: 'ready', document })
      setPdfTab(false)
      setManualMode(false)
      setTask(document.suggestedTask)
      setRun({ status: 'idle' })
    } catch (error) {
      if (seq !== captureSeq.current) return
      setCapture({ status: 'error', message: errorMessage(error) })
    } finally {
      if (seq === captureSeq.current) setReadingPdf(false)
    }
  }, [])

  const applySelection = useCallback(async (text: string, pendingUrl?: string) => {
    captureSeq.current += 1
    runSeq.current += 1
    let title = 'Selected text'
    let url = pendingUrl ?? ''
    try {
      const [tab] = await chrome.tabs.query({
        active: true,
        lastFocusedWindow: true,
      })
      if (tab?.title) title = `Selection · ${tab.title}`
      if (!url && tab?.url) url = tab.url
    } catch {
      // Tab metadata is optional; the selection text is enough.
    }
    const document = toCapturedDocument({ title, url, text }, 'selection')
    setCapture({ status: 'ready', document })
    setManualMode(false)
    setTask('explain')
    setRun({ status: 'idle' })
  }, [])

  useEffect(() => {
    if (!isExtensionRuntime) return
    const storage = chrome.storage.session
    if (!storage) return

    let active = true

    const consumeSelection = (value: unknown) => {
      if (!active || !isPendingSelection(value)) return
      void applySelection(value.text, value.url)
      void storage.remove(PENDING_SELECTION_KEY).catch(() => undefined)
    }

    const consumePage = (value: unknown) => {
      if (!active || !isPendingPage(value)) return
      void captureCurrentPage()
      void storage.remove(PENDING_PAGE_KEY).catch(() => undefined)
    }

    void storage
      .get([PENDING_SELECTION_KEY, PENDING_PAGE_KEY])
      .then((items) => {
        if (!active) return
        if (isPendingSelection(items[PENDING_SELECTION_KEY])) {
          consumeSelection(items[PENDING_SELECTION_KEY])
          return
        }
        if (isPendingPage(items[PENDING_PAGE_KEY])) {
          consumePage(items[PENDING_PAGE_KEY])
          return
        }
        void captureCurrentPage()
      })
      .catch(() => {
        if (active) void captureCurrentPage()
      })

    const onChanged = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (areaName !== 'session') return
      if (changes[PENDING_SELECTION_KEY]) {
        consumeSelection(changes[PENDING_SELECTION_KEY].newValue)
      }
      if (changes[PENDING_PAGE_KEY]) {
        consumePage(changes[PENDING_PAGE_KEY].newValue)
      }
    }

    chrome.storage.onChanged.addListener(onChanged)

    return () => {
      active = false
      chrome.storage.onChanged.removeListener(onChanged)
    }
  }, [applySelection, captureCurrentPage])

  useEffect(() => {
    if (!isExtensionRuntime) return
    let timer: number | undefined

    const schedule = () => {
      if (manualMode) return
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        void captureCurrentPage()
      }, 350)
    }

    const refreshPdf = () => {
      void detectPdfTab()
        .then((isPdf) => setPdfTab(isPdf))
        .catch(() => undefined)
    }

    refreshPdf()

    const onActivated = () => {
      schedule()
      refreshPdf()
    }
    const onUpdated = (tabId: number, info: chrome.tabs.OnUpdatedInfo) => {
      if (info.status !== 'complete') return
      void chrome.tabs
        .query({ active: true, lastFocusedWindow: true })
        .then(([tab]) => {
          if (tab?.id === tabId) {
            schedule()
            refreshPdf()
          }
        })
        .catch(() => undefined)
    }

    chrome.tabs.onActivated.addListener(onActivated)
    chrome.tabs.onUpdated.addListener(onUpdated)

    return () => {
      window.clearTimeout(timer)
      chrome.tabs.onActivated.removeListener(onActivated)
      chrome.tabs.onUpdated.removeListener(onUpdated)
    }
  }, [captureCurrentPage, manualMode])

  const documentText = manualMode
    ? manualText
    : capture.status === 'ready'
      ? capture.document.text
      : ''
  const hasDocument = documentText.trim().length > 0
  const heuristic = useMemo(() => analyzeFinancial(documentText), [documentText])

  const decision = useMemo(
    () =>
      routeRequest({
        task,
        primary: documentText,
        secondary,
        mode,
        device,
        online,
      }),
    [task, documentText, secondary, mode, device, online],
  )

  const isCompare = task === 'compare'
  const running = run.status === 'running'
  const hasSecondDocument = secondary.trim().length > 0
  const analyzeBlocked =
    !hasDocument ||
    Boolean(decision.blocked) ||
    (isCompare && !hasSecondDocument) ||
    !isFirebaseConfigured ||
    running

  function resetOutput() {
    runSeq.current += 1
    setRun({ status: 'idle' })
  }

  function updateMode(next: RoutingMode) {
    modeTouched.current = true
    setMode(next)
    resetOutput()
    void saveRoutingMode(next)
  }

  function chooseTask(next: TaskId) {
    setTask(next)
    if (next !== 'compare') setSecondary('')
    resetOutput()
  }

  function handleManualTextChange(text: string) {
    setManualText(text)
    resetOutput()
  }

  function toggleManual(value: boolean) {
    if (value) captureSeq.current += 1
    setManualMode(value)
    if (value && !manualText && capture.status === 'ready') {
      setManualText(capture.document.text)
    }
    resetOutput()
  }

  function recapture() {
    setManualMode(false)
    void captureCurrentPage()
  }

  async function handleAnalyze() {
    if (analyzeBlocked) return

    const plannedDecision = decision
    const seq = runSeq.current + 1
    runSeq.current = seq
    setRun({
      status: 'running',
      decision: plannedDecision,
      progress: null,
      partialText: '',
    })

    try {
      const context =
        !manualMode && capture.status === 'ready'
          ? {
              title: capture.document.title,
              domain: capture.document.domain,
            }
          : undefined
      const prompt = buildPrompt(
        task,
        documentText,
        isCompare ? secondary : undefined,
        context,
      )
      const result = await analyzeDocument({
        decision: plannedDecision,
        prompt,
        awaitDeviceInit: device.state === 'available',
        onDownloadProgress: (progress) => {
          if (seq !== runSeq.current) return
          setRun((previous) =>
            previous.status === 'running' ? { ...previous, progress } : previous,
          )
        },
        onChunk: (text, source) => {
          if (seq !== runSeq.current) return
          setRun((previous) =>
            previous.status === 'running'
              ? {
                  ...previous,
                  partialText: text,
                  inferenceSource: source ?? previous.inferenceSource,
                }
              : previous,
          )
        },
      })
      if (seq !== runSeq.current) return
      setRun({ status: 'done', result })
      void refreshDevice()
    } catch (error) {
      if (seq !== runSeq.current) return
      setRun({
        status: 'error',
        message: errorMessage(error),
        decision: plannedDecision,
      })
    }
  }

  async function handlePrepare() {
    if (!isFirebaseConfigured || preparing) return
    setPreparing(true)
    setPrepareProgress(0)
    try {
      await prepareDeviceModel((progress) => setPrepareProgress(progress))
      await refreshDevice()
    } catch (error) {
      setRun({
        status: 'error',
        message: `Could not prepare Gemini Nano: ${errorMessage(error)}`,
      })
    } finally {
      setPreparing(false)
      setPrepareProgress(null)
    }
  }

  const hint = !hasDocument
    ? isExtensionRuntime
      ? 'Open a financial document in this tab, or paste the text.'
      : 'Paste a document to begin.'
    : isCompare && !hasSecondDocument
      ? 'Paste a second document to compare.'
      : decision.blocked
        ? decision.blocked
        : !isFirebaseConfigured
          ? 'Add Firebase config to .env.local to enable inference.'
          : `≈ ${decision.estimatedTokens.toLocaleString()} tokens ${
              decision.target === 'on_device'
                ? 'stay on this device with Gemini Nano.'
                : 'are sent to the Gemini cloud.'
            }`

  const deviceReady = device.state === 'available'
  const statusLabel = !isFirebaseConfigured
    ? 'Setup needed'
    : deviceReady
      ? 'On-device ready'
      : online
        ? 'Cloud ready'
        : 'Offline'
  const statusShort = !isFirebaseConfigured
    ? 'Setup'
    : deviceReady
      ? 'Nano'
      : online
        ? 'Cloud'
        : 'Offline'
  const statusTone = !isFirebaseConfigured
    ? 'is-warn'
    : deviceReady
      ? 'is-ok'
      : online
        ? 'is-neutral'
        : 'is-warn'

  return (
    <div className={`app${isExtensionRuntime ? ' app--panel' : ''}`}>
      <header className="topbar">
        <div className="brand">
          <span className="brand__mark">
            <ShieldIcon />
          </span>
          <div className="brand__copy">
            <h1>ClearLedger</h1>
            <p>Private finance explainer</p>
          </div>
        </div>
        <span className={`status-chip ${statusTone}`} title={device.detail}>
          <span className="dot" />
          <span className="status-chip__long">{statusLabel}</span>
          <span className="status-chip__short">{statusShort}</span>
        </span>
      </header>

      {!isFirebaseConfigured && (
        <div className="notice" role="status">
          <AlertIcon />
          <p>
            <strong>Firebase is not configured.</strong> Add your web app values
            to <code>.env.local</code> and rebuild to enable analysis.
          </p>
        </div>
      )}

      {isFirebaseConfigured && appCheckMode === 'off' && (
        <div className="notice" role="status">
          <AlertIcon />
          <p>
            <strong>App Check is off.</strong> Set a debug token or reCAPTCHA
            site key before relying on this build.
          </p>
        </div>
      )}

      <main className="workspace">
        <div className="workspace__main">
          <PageContextCard
            capture={capture}
            manualMode={manualMode}
            manualText={manualText}
            isExtension={isExtensionRuntime}
            looksFinancial={heuristic.looksFinancial}
            signals={heuristic.signals}
            onManualTextChange={handleManualTextChange}
            onToggleManual={toggleManual}
            onRecapture={recapture}
            pdfAvailable={pdfTab}
            readingPdf={readingPdf}
            onReadPdf={() => void readCurrentPdf()}
            onPdfFile={(file) => void readPdfFile(file)}
          />

          <section className="card">
            <div className="card-head">
              <div className="card-head__title">
                <span className="card-head__mark">
                  <SparkIcon />
                </span>
                <div>
                  <span className="eyebrow">Task</span>
                  <h2>What should we do?</h2>
                </div>
              </div>
            </div>

            <TaskPicker value={task} onChange={chooseTask} />
            <p className="control-hint">{taskById(task).hint}</p>

            {isCompare && (
              <div className="compare-block">
                <label className="field-label" htmlFor="secondary">
                  Second document
                </label>
                <textarea
                  id="secondary"
                  className="document-input document-input--secondary"
                  value={secondary}
                  onChange={(event) => {
                    setSecondary(event.target.value)
                    resetOutput()
                  }}
                  placeholder="Paste the second document to compare."
                  spellCheck={false}
                />
                {!hasSecondDocument && (
                  <p className="document-meta__warn">
                    A second document is required for a comparison.
                  </p>
                )}
              </div>
            )}

            <div className="action-block">
              <PrivacyBadge decision={decision} hasDocument={hasDocument} />

              <button
                type="button"
                className="analyze-button"
                onClick={() => void handleAnalyze()}
                disabled={analyzeBlocked}
              >
                {running ? (
                  <>
                    <span className="spinner spinner--button" aria-hidden="true" />
                    Analyzing…
                  </>
                ) : (
                  <>
                    <SparkIcon />
                    {isCompare ? 'Compare documents' : 'Analyze this document'}
                  </>
                )}
              </button>

              <p className={`analyze-hint${decision.blocked ? ' analyze-hint--warn' : ''}`}>
                <InfoIcon />
                <span>{hint}</span>
              </p>
            </div>
          </section>
        </div>

        <div className="workspace__result">
          <ResultPanel
            run={run}
            cloudModel={cloudModel}
            onRetry={() => void handleAnalyze()}
          />
        </div>
      </main>

      <div className="settings-bar">
        <button
          type="button"
          className="ghost-button"
          onClick={() => setSettingsOpen((value) => !value)}
          aria-expanded={settingsOpen}
        >
          <SettingsIcon />
          Settings
        </button>
        <span className="settings-bar__meta">
          <span
            className={`dot ${device.state === 'available' ? 'dot--ok' : 'dot--muted'}`}
          />
          {mode === 'on_device'
            ? 'On-device only'
            : mode === 'cloud'
              ? 'Cloud only'
              : 'Auto route'}
          <span aria-hidden="true"> · </span>
          {device.state === 'available'
            ? 'Nano ready'
            : device.state === 'checking'
              ? 'Checking Nano'
              : 'Cloud fallback'}
        </span>
      </div>

      <SettingsPanel
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        mode={mode}
        onModeChange={updateMode}
        device={device}
        online={online}
        appCheckMode={appCheckMode}
        firebaseReady={isFirebaseConfigured}
        preparing={preparing}
        progress={prepareProgress}
        onPrepare={() => void handlePrepare()}
        onRefreshDevice={() => void refreshDevice()}
      />

      <footer className="footer">
        <p>
          <strong>ClearLedger</strong> reads the page you are viewing and decides
          visibly: short, private text runs on Gemini Nano in Chrome. Long or
          comparative requests escalate to Gemini in the cloud.
        </p>
        <p>Not financial advice. Built with Firebase AI Logic and App Check.</p>
      </footer>
    </div>
  )
}

export default App
