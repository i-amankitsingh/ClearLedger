import { useRef, type ChangeEvent } from 'react'
import type { CaptureState } from '../types'
import { formatCount, truncateChars } from '../lib/format'
import {
  AlertIcon,
  ChevronDownIcon,
  FileTextIcon,
  GlobeIcon,
  LockIcon,
  PasteIcon,
  RefreshIcon,
  SettingsIcon,
  UploadIcon,
} from './icons'

interface PageContextCardProps {
  capture: CaptureState
  manualMode: boolean
  manualText: string
  isExtension: boolean
  looksFinancial: boolean
  signals: string[]
  onManualTextChange: (text: string) => void
  onToggleManual: (value: boolean) => void
  onRecapture: () => void
  pdfAvailable: boolean
  readingPdf: boolean
  onReadPdf: () => void
  onPdfFile: (file: File) => void
}

const SOURCE_LABEL: Record<string, string> = {
  page: 'Web page',
  pdf: 'PDF',
  selection: 'Selection',
  paste: 'Pasted',
}

export function PageContextCard({
  capture,
  manualMode,
  manualText,
  isExtension,
  looksFinancial,
  signals,
  onManualTextChange,
  onToggleManual,
  onRecapture,
  pdfAvailable,
  readingPdf,
  onReadPdf,
  onPdfFile,
}: PageContextCardProps) {
  const fileRef = useRef<HTMLInputElement>(null)

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) onPdfFile(file)
  }

  const openExtensionSettings = () => {
    if (!isExtension) return
    void chrome.tabs.create({
      url: `chrome://extensions/?id=${chrome.runtime.id}`,
    })
  }

  const uploadAction = (
    variant: 'ghost-button' | 'secondary-button' = 'ghost-button',
  ) => (
    <button
      type="button"
      className={variant}
      onClick={() => fileRef.current?.click()}
      disabled={readingPdf}
    >
      <UploadIcon />
      Upload PDF
    </button>
  )

  const pdfAction = (variant: 'ghost-button' | 'secondary-button') =>
    pdfAvailable ? (
      <button
        type="button"
        className={variant}
        onClick={onReadPdf}
        disabled={readingPdf}
      >
        {readingPdf ? (
          <span className="spinner spinner--small" aria-hidden="true" />
        ) : (
          <FileTextIcon />
        )}
        {readingPdf ? 'Reading PDF…' : 'Read this PDF'}
      </button>
    ) : null

  const header = (
    <div className="card-head">
      <div className="card-head__title">
        <span className="card-head__mark">
          <FileTextIcon />
        </span>
        <div>
          <span className="eyebrow">Document</span>
          <h2>What we&rsquo;ll analyze</h2>
        </div>
      </div>
      {isExtension && !manualMode && capture.status === 'ready' && (
        <button type="button" className="ghost-button" onClick={onRecapture}>
          <RefreshIcon />
          Recapture
        </button>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={handleFile}
      />
    </div>
  )

  if (manualMode) {
    const count = manualText.trim().length
    return (
      <section className="card">
        {header}
        <textarea
          className="document-input"
          value={manualText}
          onChange={(event) => onManualTextChange(event.target.value)}
          placeholder="Paste a bank statement, invoice, fund factsheet, or portfolio table. Numbers and table rows are fine."
          spellCheck={false}
          aria-label="Pasted document text"
        />
        <div className="card-foot">
          <span className="muted small">
            {count > 0 ? `${formatCount(count)} characters` : 'Nothing pasted yet'}
          </span>
          <div className="card-actions">
            {uploadAction()}
            {pdfAction('ghost-button')}
            {isExtension && (
              <button
                type="button"
                className="ghost-button"
                onClick={onRecapture}
              >
                <GlobeIcon />
                Read current page
              </button>
            )}
          </div>
        </div>
      </section>
    )
  }

  if (capture.status === 'capturing' || capture.status === 'idle') {
    return (
      <section className="card">
        {header}
        <div className="capture-status">
          <span className="spinner" aria-hidden="true" />
          <div>
            <strong>
              {readingPdf ? 'Reading the PDF…' : 'Reading the current page…'}
            </strong>
            <p>
              {readingPdf
                ? 'Extracting selectable text from the first 30 pages. Nothing leaves this device.'
                : 'Extracting the document text. Nothing leaves this device.'}
            </p>
          </div>
        </div>
      </section>
    )
  }

  if (capture.status === 'error') {
    const permissionBlocked =
      /allow access to file urls|blocking local files|file access/i.test(
        capture.message,
      )

    return (
      <section className="card">
        {header}
        <div
          className={`capture-status ${
            permissionBlocked
              ? 'capture-status--warn'
              : 'capture-status--error'
          }`}
          role="alert"
        >
          <AlertIcon />
          <div>
            <strong>
              {permissionBlocked
                ? 'Chrome is blocking local files'
                : 'Could not read this page'}
            </strong>
            <p>{capture.message}</p>
            {permissionBlocked && (
              <ol className="capture-steps">
                <li>Open the extension settings.</li>
                <li>Turn on “Allow access to file URLs”.</li>
                <li>Return to the PDF tab and try again.</li>
              </ol>
            )}
          </div>
        </div>
        <div className="card-foot">
          <div className="card-actions">
            {permissionBlocked && isExtension && (
              <button
                type="button"
                className="secondary-button"
                onClick={openExtensionSettings}
              >
                <SettingsIcon />
                Open extension settings
              </button>
            )}
            {uploadAction('secondary-button')}
            {pdfAction('secondary-button')}
            <button type="button" className="ghost-button" onClick={onRecapture}>
              <RefreshIcon />
              Try again
            </button>
            <button
              type="button"
              className="ghost-button"
              onClick={() => onToggleManual(true)}
            >
              <PasteIcon />
              Paste text instead
            </button>
          </div>
        </div>
      </section>
    )
  }

  const doc = capture.document
  const preview = truncateChars(doc.text, 1600)

  return (
    <section className="card">
      {header}

      <div className="doc-summary">
        <span className="doc-summary__icon">
          <FileTextIcon />
        </span>
        <div className="doc-summary__copy">
          <strong title={doc.title}>{doc.title}</strong>
          <span className="doc-summary__meta">
            {doc.domain || (doc.source === 'pdf' ? 'PDF file' : 'This page')}
            <span aria-hidden="true">·</span>
            {formatCount(doc.charCount)} characters
            {doc.truncated && (
              <>
                <span aria-hidden="true">·</span>
                trimmed
              </>
            )}
          </span>
        </div>
        <span className="source-pill">{SOURCE_LABEL[doc.source] ?? 'Page'}</span>
      </div>

      <div className="doc-badges">
        {looksFinancial ? (
          <span className="badge badge--ok">
            <LockIcon />
            Looks like a financial document
          </span>
        ) : (
          <span className="badge">No clear finance signals — analyze anyway</span>
        )}
        {looksFinancial && signals.length > 0 && (
          <span className="badge badge--quiet">{signals.join(' · ')}</span>
        )}
      </div>

      <details className="preview">
        <summary>
          <span className="preview__label">
            <FileTextIcon />
            Preview extracted text
          </span>
          <span className="preview__hint">
            {formatCount(doc.charCount)} chars
            <ChevronDownIcon className="preview__chevron" />
          </span>
        </summary>
        <pre className="preview__body">{preview}</pre>
      </details>

      <div className="card-foot">
        <div className="card-actions">
          {uploadAction()}
          {pdfAction('ghost-button')}
          <button
            type="button"
            className="ghost-button"
            onClick={() => onToggleManual(true)}
          >
            <PasteIcon />
            Paste instead
          </button>
        </div>
        <span className="muted small">Processed only when you click Analyze</span>
      </div>
    </section>
  )
}
