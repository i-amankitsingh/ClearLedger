import type { FinancialHeuristic, TaskId } from '../types'

interface SignalGroup {
  task: TaskId
  words: string[]
}

const GROUPS: SignalGroup[] = [
  {
    task: 'unusual',
    words: [
      'transaction',
      'transactions',
      'debit',
      'credit',
      'withdrawal',
      'deposit',
      'balance',
      'statement',
      'overdraft',
      'wire',
      'transfer',
      'fee',
      'fees',
      'invoice',
      'payment',
      'payee',
      'interest charged',
    ],
  },
  {
    task: 'risk',
    words: [
      'portfolio',
      'holdings',
      'allocation',
      'diversification',
      'concentration',
      'asset',
      'assets',
      'equity',
      'equities',
      'bond',
      'bonds',
      'market value',
      'weight',
      'position',
      'exposure',
      'brokerage',
      'dividend',
    ],
  },
  {
    task: 'explain',
    words: [
      'fund',
      'funds',
      'factsheet',
      'expense ratio',
      'nav',
      'benchmark',
      'return',
      'returns',
      'yield',
      'annualized',
      'management fee',
      'prospectus',
      'mutual fund',
      'etf',
      '401k',
      'ira',
      'annuity',
      'premium',
      'deductible',
      'principal',
      'apr',
      'mortgage',
    ],
  },
]

const CURRENCY = /[$€£¥₹]/
const MONEY = /(?:[$€£¥₹]\s?)?\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+\.\d{2}%?/g
const PERCENT = /\d+(?:\.\d+)?\s?%/

export function analyzeFinancial(text: string): FinancialHeuristic {
  const sample = text.slice(0, 40_000).toLowerCase()
  if (!sample.trim()) {
    return { looksFinancial: false, suggestedTask: 'explain', score: 0, signals: [] }
  }

  const scores = new Map<TaskId, number>()
  const signals: string[] = []

  for (const group of GROUPS) {
    let hits = 0
    for (const word of group.words) {
      const matches = sample.split(word).length - 1
      if (matches > 0) {
        hits += Math.min(matches, 4)
        if (signals.length < 6 && matches > 0) signals.push(word)
      }
    }
    scores.set(group.task, (scores.get(group.task) ?? 0) + hits)
  }

  const moneyHits = Math.min((sample.match(MONEY) ?? []).length, 40)
  const currencyHits = (sample.match(CURRENCY) ? 1 : 0) * 6
  const percentHits = Math.min((sample.match(PERCENT) ?? []).length, 20)

  const numericWeight = moneyHits + currencyHits + percentHits * 1.5
  const wordScore = [...scores.values()].reduce((sum, value) => sum + value, 0)
  const score = wordScore + numericWeight

  let suggestedTask: TaskId = 'explain'
  let best = 0
  for (const [task, value] of scores) {
    if (value > best) {
      best = value
      suggestedTask = task
    }
  }

  const looksFinancial =
    score >= 14 &&
    (currencyHits > 0 || moneyHits >= 3 || percentHits >= 2) &&
    wordScore >= 3

  return {
    looksFinancial,
    suggestedTask,
    score: Math.round(score),
    signals: [...new Set(signals)].slice(0, 6),
  }
}
