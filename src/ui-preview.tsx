import { createRoot } from 'react-dom/client'
import './index.css'
import './App.css'
import { ResultPanel } from './components/ResultPanel'
import { SettingsPanel } from './components/SettingsPanel'
import type { RunState } from './types'

const sample = `WHAT THIS IS: This is a monthly checking statement for an account ending in 4821.

KEY NUMBERS:
- Closing balance: $12,480.32
- Total deposits: $6,250.00
- Total withdrawals: $4,910.18
- Service fee: $12.00
- Overdraft fee: $35.00

WHAT IT MEANS:
The account stayed **positive** for the full statement period. Deposits covered withdrawals with room to spare, and the closing balance is higher than the opening balance.

Most activity looks routine. The **overdraft fee** is the only item that stands out, because the statement shows a positive balance on the same date.

FLAGS:
- **Jun 14 — Overdraft fee — $35.00** — Charged while the closing balance stayed positive.
- **Jun 03 — Duplicate service fee — $12.00** — Two identical fees appear two days apart.

QUESTIONS TO ASK:
1. Why was the overdraft fee charged?
2. Can the duplicate service fee be reversed?
3. Is there a monthly fee waiver for this account type?

WHAT TO CHECK NEXT:
- Compare the fee dates with your transaction history.
- Ask the provider for a fee breakdown.
- Confirm the account's minimum balance requirement.

| Item | Amount |
| --- | --- |
| Opening balance | $11,140.50 |
| Closing balance | $12,480.32 |`

const decision = {
  target: 'on_device',
  firebaseMode: 'prefer_on_device',
  estimatedTokens: 1240,
  reasons: [],
  warnings: [],
}

const done = {
  status: 'done',
  result: {
    text: sample,
    inferenceSource: 'on_device',
    decision,
    latencyMs: 1840,
    cloudModel: 'gemini-2.5-flash',
  },
} as unknown as RunState

const streaming = {
  status: 'running',
  decision,
  progress: null,
  partialText: `WHAT THIS IS: This is a monthly checking statement for an account ending in 4821.

KEY NUMBERS:
- Closing balance: $12,480.32
- Total deposits: $6,250.00
- Service fee: $12.00

WHAT IT MEANS:
The account stayed **positive** for the full statement period.`,
  inferenceSource: 'on_device',
} as RunState

const error = {
  status: 'error',
  message:
    'The on-device model is not ready yet. Prepare Gemini Nano in Settings, then try again.',
  decision,
} as RunState

function Preview() {
  const settings = new URLSearchParams(location.search).has('settings')

  return (
    <div className="app app--panel" style={{ maxWidth: 430, margin: '0 auto' }}>
      <ResultPanel run={done} cloudModel="gemini-2.5-flash" onRetry={() => {}} />
      <div style={{ height: 16 }} />
      <ResultPanel
        run={streaming}
        cloudModel="gemini-2.5-flash"
        onRetry={() => {}}
      />
      <div style={{ height: 16 }} />
      <ResultPanel
        run={error}
        cloudModel="gemini-2.5-flash"
        onRetry={() => {}}
      />
      <div style={{ height: 16 }} />
      <ResultPanel
        run={{ status: 'idle' }}
        cloudModel="gemini-2.5-flash"
        onRetry={() => {}}
      />
      <SettingsPanel
        open={settings}
        onClose={() => {}}
        mode="auto"
        onModeChange={() => {}}
        device={{
          state: 'downloadable',
          detail: 'Chrome can download Gemini Nano for this device.',
        }}
        online
        appCheckMode="debug"
        firebaseReady
        preparing={false}
        progress={0.42}
        onPrepare={() => {}}
        onRefreshDevice={() => {}}
      />
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<Preview />)
