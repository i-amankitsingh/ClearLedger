import { useMemo } from 'react'
import type { ReactNode } from 'react'
import {
  AlertIcon,
  ArrowRightIcon,
  ChartIcon,
  CheckIcon,
  FileTextIcon,
  SparkIcon,
} from './icons'
import {
  parseInline,
  parseMarkdown,
  type InlineToken,
  type MarkdownBlock,
} from '../lib/markdown'

type Tone = 'neutral' | 'data' | 'warn' | 'ok' | 'action' | 'insight'

function toneForHeading(heading: string): Tone {
  const value = heading.toUpperCase()
  if (/(NO FLAGS|NONE FOUND|NOTHING UNUSUAL|NO ISSUES)/.test(value)) return 'ok'
  if (/(FLAG|RISK|UNUSUAL|WARNING|CONCENTRATION)/.test(value)) return 'warn'
  if (/(KEY NUMBER|SNAPSHOT|BALANCE|AMOUNT|COST|FEE|VALUE)/.test(value)) return 'data'
  if (/(QUESTION|CHECK NEXT|NEXT STEP|ACTION|TO ASK)/.test(value)) return 'action'
  if (/(WHAT IT MEANS|WHAT CHANGED|INSIGHT|PATTERN|DIVERSIFICATION)/.test(value)) {
    return 'insight'
  }
  return 'neutral'
}

function toneIcon(tone: Tone): ReactNode {
  switch (tone) {
    case 'data':
      return <ChartIcon />
    case 'warn':
      return <AlertIcon />
    case 'ok':
      return <CheckIcon />
    case 'action':
      return <ArrowRightIcon />
    case 'insight':
      return <SparkIcon />
    default:
      return <FileTextIcon />
  }
}

function renderInline(tokens: InlineToken[]): ReactNode[] {
  return tokens.map((token, index) => {
    switch (token.type) {
      case 'strong':
        return <strong key={index}>{token.value}</strong>
      case 'em':
        return <em key={index}>{token.value}</em>
      case 'del':
        return <del key={index}>{token.value}</del>
      case 'code':
        return <code key={index}>{token.value}</code>
      case 'amount':
        return (
          <span className="md-amount" key={index}>
            {token.value}
          </span>
        )
      default:
        return <span key={index}>{token.value}</span>
    }
  })
}

function Inline({ text }: { text: string }) {
  return <>{renderInline(parseInline(text))}</>
}

function Block({ block, tone }: { block: MarkdownBlock; tone: Tone }) {
  switch (block.type) {
    case 'paragraph':
      return (
        <p className="md-p">
          <Inline text={block.text} />
        </p>
      )

    case 'list': {
      const Tag = block.ordered ? 'ol' : 'ul'
      return (
        <Tag className={`md-list${block.ordered ? ' md-list--ordered' : ''}`}>
          {block.items.map((item, index) => (
            <li className="md-list__item" key={index}>
              <span className="md-list__marker" aria-hidden="true">
                {block.ordered ? index + 1 : tone === 'ok' ? <CheckIcon /> : null}
              </span>
              <span className="md-list__text">
                <Inline text={item} />
              </span>
            </li>
          ))}
        </Tag>
      )
    }

    case 'quote':
      return (
        <blockquote className="md-quote">
          <Inline text={block.text} />
        </blockquote>
      )

    case 'rule':
      return <hr className="md-rule" />

    case 'table':
      return (
        <div className="md-table-wrap">
          <table className="md-table">
            <thead>
              <tr>
                {block.header.map((cell, index) => (
                  <th key={index}>
                    <Inline text={cell} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex}>
                      <Inline text={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )

    case 'heading':
      return null
  }
}

interface Group {
  heading: Extract<MarkdownBlock, { type: 'heading' }> | null
  blocks: MarkdownBlock[]
}

function groupBlocks(blocks: MarkdownBlock[]): Group[] {
  const groups: Group[] = []

  for (const block of blocks) {
    if (block.type === 'heading') {
      groups.push({ heading: block, blocks: [] })
      continue
    }
    if (groups.length === 0) groups.push({ heading: null, blocks: [] })
    groups[groups.length - 1].blocks.push(block)
  }

  return groups
}

function firstText(blocks: MarkdownBlock[]): string {
  for (const block of blocks) {
    if (block.type === 'paragraph') return block.text
    if (block.type === 'list') return block.items.join(' ')
  }
  return ''
}

function toneForGroup(group: Group): Tone {
  if (!group.heading) return 'neutral'
  const tone = toneForHeading(group.heading.text)
  if (
    tone === 'warn' &&
    /(none found|nothing unusual|no unusual|no flags|not shown)/i.test(
      firstText(group.blocks),
    )
  ) {
    return 'ok'
  }
  return tone
}

interface MarkdownProps {
  text: string
  streaming?: boolean
}

export function Markdown({ text, streaming = false }: MarkdownProps) {
  const blocks = useMemo(() => parseMarkdown(text), [text])
  const groups = useMemo(() => groupBlocks(blocks), [blocks])

  return (
    <div className={`md${streaming ? ' md--streaming' : ''}`}>
      {groups.map((group, index) => {
        const tone = toneForGroup(group)

        return (
          <section
            className={`md-section md-section--${tone}${
              group.heading ? '' : ' md-section--intro'
            }`}
            key={`${group.heading?.text ?? 'intro'}-${index}`}
          >
            {group.heading && (
              <div className="md-section__head">
                <span className="md-section__icon">{toneIcon(tone)}</span>
                <h4 className="md-section__title">{group.heading.text}</h4>
              </div>
            )}
            <div className="md-section__body">
              {group.blocks.map((block, blockIndex) => (
                <Block block={block} tone={tone} key={blockIndex} />
              ))}
            </div>
          </section>
        )
      })}
      {streaming && <span className="md-caret" aria-hidden="true" />}
    </div>
  )
}
