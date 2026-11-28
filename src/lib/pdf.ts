import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

const MAX_CHARS = 60_000
const MAX_PAGES = 30

export type PdfErrorCode = 'permission' | 'not-pdf' | 'empty' | 'failed'

export class PdfError extends Error {
  code: PdfErrorCode

  constructor(code: PdfErrorCode, message: string) {
    super(message)
    this.name = 'PdfError'
    this.code = code
  }
}

function clean(value: string): string {
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function isFileUrl(url: string): boolean {
  return /^file:/i.test(url)
}

export async function hasFileSchemeAccess(): Promise<boolean> {
  try {
    const extensionApi =
      typeof chrome !== 'undefined' ? chrome.extension : undefined
    const check = extensionApi?.isAllowedFileSchemeAccess
    if (!check) return false

    // Chrome has shipped both callback-only and promise versions of this API.
    return await new Promise<boolean>((resolve) => {
      let settled = false
      const finish = (value: boolean) => {
        if (settled) return
        settled = true
        resolve(value)
      }

      try {
        const maybe = (
          extensionApi.isAllowedFileSchemeAccess as (
            callback: (value: boolean) => void,
          ) => Promise<boolean> | void
        )((value) => finish(Boolean(value)))

        if (maybe && typeof maybe.then === 'function') {
          maybe
            .then((value) => finish(Boolean(value)))
            .catch(() => finish(false))
        }
      } catch {
        finish(false)
      }
    })
  } catch {
    return false
  }
}

function xhrBuffer(url: string): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('GET', url)
    request.responseType = 'arraybuffer'
    request.onload = () => {
      if (
        request.response instanceof ArrayBuffer &&
        request.response.byteLength > 0
      ) {
        resolve(request.response)
      } else {
        reject(new Error('The file returned no data.'))
      }
    }
    request.onerror = () => reject(new Error('Chrome could not open this file.'))
    request.onabort = () => reject(new Error('Reading the file was cancelled.'))
    request.send()
  })
}

async function loadPdfBuffer(url: string): Promise<ArrayBuffer> {
  const file = isFileUrl(url)

  if (file && !(await hasFileSchemeAccess())) {
    throw new PdfError(
      'permission',
      'Chrome is blocking local files. Turn on “Allow access to file URLs” for ClearLedger, then try again — or upload the PDF instead.',
    )
  }

  if (!file) {
    try {
      const response = await fetch(url, { credentials: 'include' })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return await response.arrayBuffer()
    } catch (error) {
      const detail =
        error instanceof Error ? error.message : 'The download failed.'
      throw new PdfError(
        'failed',
        `Could not download this PDF (${detail}). It may require a sign-in or block downloads. Paste the text or upload the PDF instead.`,
      )
    }
  }

  // Chrome can report a non-OK status, or resolve with an empty body, for a
  // file:// fetch even when the file is readable. Ignore the status and fall
  // back to XHR when the fetch gives us nothing usable.
  try {
    const response = await fetch(url, { credentials: 'include' })
    const data = await response.arrayBuffer()
    if (data.byteLength > 0) return data
  } catch {
    // Fall through to XHR.
  }

  try {
    return await xhrBuffer(url)
  } catch (error) {
    const detail =
      error instanceof Error ? error.message : 'Could not read the file.'
    throw new PdfError('failed', `Could not read this local PDF. ${detail}`)
  }
}

export async function extractPdfFromData(
  data: ArrayBuffer,
  maxPages = MAX_PAGES,
): Promise<string> {
  // The PDF spec allows the %PDF marker anywhere in the first 1024 bytes.
  const header = new TextDecoder().decode(
    new Uint8Array(data.slice(0, 1024)),
  )
  if (!header.includes('%PDF')) {
    throw new PdfError(
      'not-pdf',
      'This file is not a PDF. Open a PDF or upload one instead.',
    )
  }

  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc

  const task = pdfjs.getDocument({ data, useSystemFonts: true })
  let pdf: Awaited<typeof task.promise>
  try {
    pdf = await task.promise
  } catch (error) {
    await task.destroy().catch(() => undefined)
    if (error instanceof Error && /password/i.test(error.name + error.message)) {
      throw new PdfError(
        'failed',
        'This PDF is password protected. Unlock it and try again.',
      )
    }
    const detail =
      error instanceof Error && error.message ? ` ${error.message}` : ''
    console.error('pdf.js could not open the PDF', error)
    throw new PdfError('failed', `This PDF could not be parsed.${detail}`)
  }

  const pages: string[] = []
  let total = 0
  const pageCount = Math.min(pdf.numPages, maxPages)

  try {
    for (let index = 1; index <= pageCount; index += 1) {
      const page = await pdf.getPage(index)
      const content = await page.getTextContent()
      let pageText = ''
      for (const item of content.items) {
        if ('str' in item) {
          pageText += item.str
          pageText += item.hasEOL ? '\n' : ' '
        }
      }
      const cleaned = clean(pageText)
      if (cleaned) {
        pages.push(cleaned)
        total += cleaned.length
      }
      if (total >= MAX_CHARS) break
    }
  } catch (error) {
    const detail =
      error instanceof Error && error.message ? ` ${error.message}` : ''
    console.error('pdf.js could not read the PDF', error)
    throw new PdfError('failed', `This PDF could not be read.${detail}`)
  } finally {
    await task.destroy().catch(() => undefined)
  }

  const joined = clean(pages.join('\n\n'))
  if (!joined) {
    throw new PdfError(
      'empty',
      'This PDF has no selectable text. It may be a scan — paste the text instead.',
    )
  }

  return joined.length > MAX_CHARS ? joined.slice(0, MAX_CHARS) : joined
}

export async function extractPdfText(url: string): Promise<string> {
  return extractPdfFromData(await loadPdfBuffer(url))
}

export async function extractPdfFromFile(file: File): Promise<string> {
  return extractPdfFromData(await file.arrayBuffer())
}
