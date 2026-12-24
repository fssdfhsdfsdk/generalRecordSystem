import React, { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import rehypeHighlight from 'rehype-highlight'
import { CheckOutlined, CopyOutlined } from '@ant-design/icons'
import 'highlight.js/styles/github-dark.css'

const CODE_TOKEN_OPEN = '\uE000'
const CODE_TOKEN_CLOSE = '\uE001'
const FENCE_OPEN_RE = /^[ \t]{0,3}(`{3,}|~{3,})/
const FENCE_CLOSE_RE = /^[ \t]{0,3}(`{3,}|~{3,})[ \t]*\r?$/

/**
 * Protect fenced code blocks and inline code spans with placeholder tokens so
 * that LaTeX-looking text inside them is never rewritten.
 */
function protectCode(value) {
  const blocks = []
  const stash = (text) => {
    const token = `${CODE_TOKEN_OPEN}${blocks.length}${CODE_TOKEN_CLOSE}`
    blocks.push(text)
    return token
  }

  const lines = String(value).split('\n')
  const output = []
  let buffer = null
  let fenceChar = ''
  let fenceLength = 0

  for (const line of lines) {
    if (buffer) {
      buffer.push(line)
      const close = line.match(FENCE_CLOSE_RE)
      if (close && close[1][0] === fenceChar && close[1].length >= fenceLength) {
        output.push(stash(buffer.join('\n')))
        buffer = null
      }
      continue
    }

    const open = line.match(FENCE_OPEN_RE)
    if (open) {
      buffer = [line]
      fenceChar = open[1][0]
      fenceLength = open[1].length
      continue
    }

    output.push(line)
  }

  if (buffer) output.push(stash(buffer.join('\n')))

  const text = output
    .join('\n')
    .replace(/(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g, (match) => stash(match))

  return { text, blocks }
}

export function countPrecedingBackslashes(text, index) {
  let count = 0
  let cursor = index - 1
  while (cursor >= 0 && text[cursor] === '\\') {
    count += 1
    cursor -= 1
  }
  return count
}

/**
 * Turndown escapes Markdown punctuation inside pasted LaTeX bodies
 * (`\\frac`, `x\_{0}`, `\[`...). Restore one escaping layer before KaTeX.
 */
export function restoreEscapedMath(value) {
  return String(value ?? '')
    .replace(/\\\\/g, '\\')
    .replace(/(?<!\\)\\_/g, '_')
    .replace(/(?<!\\)\\\*/g, '*')
    .replace(/(?<!\\)\\\[/g, '[')
    .replace(/(?<!\\)\\\]/g, ']')
    .replace(/(?<!\\)\\`/g, '`')
}

/**
 * remark-math only understands `$…$` and `$$…$$`. Normalize `\(...\)` /
 * `\[...\]` and their double-backslash variants `\\(...\\)` / `\\[...\\]`.
 * Delimiters with three or more backslashes (including `\\\\(` / `\\\\[`)
 * are left untouched as escaped literal text.
 */
export function normalizeMathDelimiters(value) {
  const { text, blocks } = protectCode(value)
  const openRe = /(?<!\\)(\\{1,2})(?![\\])([\(\[])/g
  const inlineCloseRe = /(?<!\\)(\\{1,2})(?![\\])\)/g
  const blockCloseRe = /(?<!\\)(\\{1,2})(?![\\])\]/g
  let output = ''
  let last = 0
  let openMatch = openRe.exec(text)

  while (openMatch) {
    const openSlashes = openMatch[1]
    const opener = openMatch[2]
    const closeRe = opener === '(' ? inlineCloseRe : blockCloseRe
    closeRe.lastIndex = openMatch.index + openMatch[0].length
    let closeMatch = null
    let candidate = closeRe.exec(text)
    while (candidate) {
      if (candidate[1].length === openSlashes.length) {
        closeMatch = candidate
        break
      }
      candidate = closeRe.exec(text)
    }
    if (!closeMatch) {
      openMatch = openRe.exec(text)
      continue
    }
    const bodyStart = openMatch.index + openMatch[0].length
    const rawBody = text.slice(bodyStart, closeMatch.index)
    const shouldRestore = openSlashes.length === 2
    const body = shouldRestore ? restoreEscapedMath(rawBody) : rawBody
    if (openMatch.index > last) output += text.slice(last, openMatch.index)
    if (opener === '[') {
      output += `\n\n$$\n${body.trim()}\n$$\n\n`
    } else {
      output += `$${body.replace(/\s*\n\s*/g, ' ').trim()}$`
    }
    last = closeMatch.index + closeMatch[0].length
    openRe.lastIndex = last
    openMatch = openRe.exec(text)
  }

  if (last < text.length) output += text.slice(last)
  return output.replace(
    /\uE000(\d+)\uE001/g,
    (match, index) => blocks[Number(index)],
  )
}

function collectText(node) {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(collectText).join('')
  if (node?.props?.children !== undefined) return collectText(node.props.children)
  return ''
}

async function writeClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text)
    return
  }
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.style.position = 'fixed'
  textarea.style.top = '-9999px'
  textarea.setAttribute('readonly', '')
  document.body.appendChild(textarea)
  textarea.select()
  try {
    if (!document.execCommand('copy')) throw new Error('copy failed')
  } finally {
    textarea.remove()
  }
}

function CodeBlock({ node, children, ...props }) {
  const [copied, setCopied] = useState(false)
  const code = collectText(children).replace(/\n$/, '')

  const handleCopy = async (event) => {
    event.stopPropagation()
    try {
      await writeClipboard(code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="md-code-block">
      <button
        type="button"
        className="md-code-copy"
        title={copied ? '已复制' : '复制代码'}
        aria-label={copied ? '已复制' : '复制代码'}
        onClick={handleCopy}
      >
        {copied ? <CheckOutlined /> : <CopyOutlined />}
      </button>
      <pre {...props}>{children}</pre>
    </div>
  )
}

const components = {
  pre: CodeBlock,
  a({ node, ...props }) {
    return <a {...props} target="_blank" rel="noreferrer noopener" />
  },
  table({ node, ...props }) {
    return (
      <div className="md-table-wrap">
        <table {...props} />
      </div>
    )
  },
  input({ node, ...props }) {
    return <input {...props} disabled />
  },
  img({ node, ...props }) {
    return <img {...props} loading="lazy" alt={props.alt || ''} />
  },
}

function findAnnotationSource(node) {
  if (!node || typeof node !== 'object') return ''
  if (node.type === 'element' && node.tagName === 'annotation') {
    const child = node.children?.find((item) => item.type === 'text')
    return child?.value || ''
  }
  for (const child of node.children || []) {
    const found = findAnnotationSource(child)
    if (found) return found
  }
  return ''
}

/**
 * Browser clipboard serialization drops MathML <annotation>, so keep the
 * original TeX source on the KaTeX wrapper as data-tex for paste conversion.
 */
function rehypeKatexSource() {
  return (tree) => {
    const walk = (node) => {
      if (!node || typeof node !== 'object') return
      if (node.type === 'element' && node.tagName === 'span') {
        const classes = Array.isArray(node.properties?.className)
          ? node.properties.className
          : String(node.properties?.className || '').split(/\s+/)
        if (classes.includes('katex') || classes.includes('katex-display')) {
          const source = findAnnotationSource(node)
          if (source) {
            node.properties = node.properties || {}
            node.properties.dataTex = source
          }
        }
      }
      for (const child of node.children || []) walk(child)
    }
    walk(tree)
  }
}

const remarkPlugins = [remarkGfm, remarkMath]
const rehypePlugins = [
  [rehypeHighlight, { detect: true }],
  [rehypeKatex, { throwOnError: false, strict: false }],
  rehypeKatexSource,
]

export default function Markdown({ value, empty = '暂无内容' }) {
  if (!value || !String(value).trim()) {
    return <div className="md-empty">{empty}</div>
  }
  return (
    <div className="markdown-body">
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={rehypePlugins}
        components={components}
      >
        {normalizeMathDelimiters(value)}
      </ReactMarkdown>
    </div>
  )
}
