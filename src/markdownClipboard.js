import TurndownService from 'turndown'
import { gfm } from 'turndown-plugin-gfm'

const RICH_HTML_RE =
  /<(?:a\b|b\b|strong\b|i\b|em\b|u\b|s\b|del\b|strike\b|code\b|pre\b|h[1-6]\b|ul\b|ol\b|li\b|blockquote\b|table\b|thead\b|tbody\b|tfoot\b|tr\b|th\b|td\b|img\b|input\b|hr\b|sup\b|sub\b|kbd\b|mark\b|math\b)/i
const KATEX_CLASS_RE = /\bclass\s*=\s*["'][^"']*\bkatex(?:-display)?\b/i

function hasRichFormatting(html) {
  if (typeof DOMParser !== 'undefined') {
    try {
      const doc = new DOMParser().parseFromString(html, 'text/html')
      const body = doc.body
      if (!body) return false
      return Boolean(
        body.querySelector(
          'a[href], b, strong, i, em, u, s, del, strike, code, pre, h1, h2, h3, h4, h5, h6, ul, ol, blockquote, table, img, input, hr, sup, sub, kbd, mark, math, .katex, .katex-display',
        ),
      )
    } catch {
      // fall through to the string check
    }
  }
  return RICH_HTML_RE.test(html) || KATEX_CLASS_RE.test(html)
}

/**
 * Find the end of a paired backslash-delimited LaTeX segment such as
 * `\(...\)`, `\\(...\\)`, `\[...\]`, `\\[...\\]`. Any number of leading
 * backslashes is recognized so that escaped sequences can be protected from
 * Markdown escaping unchanged. Returns the exclusive end index or -1.
 */
export function findLatexSegmentEnd(text, start) {
  if (!text || text[start] !== '\\') return -1
  let cursor = start
  while (cursor < text.length && text[cursor] === '\\') cursor += 1
  const opener = text[cursor]
  if (opener !== '(' && opener !== '[') return -1
  const closer = opener === '(' ? ')' : ']'
  let index = cursor + 1
  while (index < text.length) {
    if (text[index] === closer) {
      let back = index - 1
      while (back > cursor && text[back] === '\\') back -= 1
      if (index - 1 - back >= 1) return index + 1
    }
    index += 1
  }
  return -1
}

function escapePreservingLatex(text, escapeFn) {
  const value = String(text ?? '')
  const escapePlain = (chunk) =>
    escapeFn(chunk)
      .replace(/(?<!\\)\\\[/g, '[')
      .replace(/(?<!\\)\\\]/g, ']')
  let result = ''
  let plainStart = 0
  let cursor = 0
  while (cursor < value.length) {
    if (value[cursor] !== '\\') {
      cursor += 1
      continue
    }
    const end = findLatexSegmentEnd(value, cursor)
    if (end > cursor) {
      if (cursor > plainStart) {
        result += escapePlain(value.slice(plainStart, cursor))
      }
      result += value.slice(cursor, end)
      cursor = end
      plainStart = end
      continue
    }
    let next = cursor
    while (next < value.length && value[next] === '\\') next += 1
    cursor = next
  }
  if (plainStart < value.length) {
    result += escapePlain(value.slice(plainStart))
  }
  return result
}

function katexAnnotation(node) {
  const dataTex = node.getAttribute?.('data-tex')
  if (dataTex) return dataTex.trim()
  const nested = node.querySelector?.('[data-tex]')
  if (nested) return nested.getAttribute('data-tex')?.trim() || ''
  const annotations = node.getElementsByTagName
    ? node.getElementsByTagName('annotation')
    : []
  for (let index = 0; index < annotations.length; index += 1) {
    const annotation = annotations[index]
    const encoding = annotation.getAttribute?.('encoding') || ''
    if (!encoding || encoding === 'application/x-tex') {
      return annotation.textContent?.trim() || ''
    }
  }
  return ''
}

function className(node) {
  return node?.getAttribute?.('class') || ''
}

function isKatexNode(node) {
  if (!node || node.nodeType !== 1 || node.nodeName !== 'SPAN') return false
  return /(?:^|\s)katex(?:-display)?(?:\s|$)/.test(className(node))
}

function createService() {
  const service = new TurndownService({
    headingStyle: 'atx',
    hr: '---',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    fence: '```',
    emDelimiter: '*',
    strongDelimiter: '**',
    linkStyle: 'inlined',
  })
  service.use(gfm)

  const defaultEscape = service.escape.bind(service)
  service.escape = (text) => escapePreservingLatex(text, defaultEscape)

  service.addRule('ignoreMarkdownUi', {
    filter: (node) =>
      node.nodeType === 1 &&
      (node.nodeName === 'BUTTON' ||
        /(?:^|\s)md-code-copy(?:\s|$)/.test(className(node))),
    replacement: () => '',
  })

  service.addRule('katexMath', {
    filter: isKatexNode,
    replacement: (content, node) => {
      const tex = katexAnnotation(node)
      if (!tex) return content
      const isDisplay =
        /(?:^|\s)katex-display(?:\s|$)/.test(className(node)) ||
        /(?:^|\s)katex-display(?:\s|$)/.test(className(node.parentNode))
      if (isDisplay) return `\n\n$$\n${tex}\n$$\n\n`
      return `$${tex}$`
    },
  })

  service.addRule('fencedCodeWithSafeFence', {
    filter: (node) =>
      node.nodeName === 'PRE' &&
      node.firstChild &&
      node.firstChild.nodeName === 'CODE',
    replacement: (content, node) => {
      const codeNode = node.firstChild
      const raw = codeNode.textContent || ''
      const langMatch = className(codeNode).match(/(?:language|lang)-([^\s]+)/)
      const language = langMatch ? langMatch[1] : ''
      const longestFence = Math.max(
        0,
        ...(raw.match(/`+/g) || []).map((run) => run.length),
      )
      const fence = '`'.repeat(Math.max(3, longestFence + 1))
      return `\n\n${fence}${language}\n${raw.replace(/\n$/, '')}\n${fence}\n\n`
    },
  })

  return service
}

export function htmlToMarkdown(html) {
  if (!html || !String(html).trim()) return ''
  const service = createService()
  return service
    .turndown(String(html))
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .trim()
}

/**
 * Convert clipboard HTML to Markdown only when it carries rich formatting.
 * Plain-text HTML (paragraphs/divs with no Markdown-relevant markup) returns
 * null so the browser's default plain-text paste is left untouched.
 */
const MARKDOWN_SIGNAL_PATTERNS = [
  /^---[ \t]*\n[\s\S]*?\n---[ \t]*(?:\n|$)/,
  /^[ \t]{0,3}#{1,6}[ \t]+\S/m,
  /^[ \t]{0,3}(?:```|~~~)/m,
  /^[ \t]{0,3}>[ \t]?/m,
  /^[ \t]{0,3}[-*+][ \t]+\[[ xX]\][ \t]*/m,
  /^[ \t]*\|?[ \t]*:?-{3,}:?[ \t]*\|/m,
  /!?\[\[[^\]\n]+\]\]/,
  /!?\[[^\]\n]*\]\([^)\s]+(?:\s+["'][^"']*["'])?\)/,
  /`[^`\n]+`/,
  /(?:^|[^\\])\$\$?[^$\n]+\$\$?/,
  /\\[\(\[]/,
  /^[ \t]*\[\^[^\]]+\]:/m,
]

/**
 * Obsidian and similar Markdown editors place the original Markdown source in
 * text/plain alongside rendered text/html. Keep that source untouched instead
 * of converting the HTML rendering.
 */
export function looksLikeMarkdown(text) {
  const value = String(text || '').replace(/\r\n?/g, '\n')
  if (!value.trim()) return false
  return MARKDOWN_SIGNAL_PATTERNS.some((pattern) => pattern.test(value))
}

/**
 * Convert clipboard HTML to Markdown only when it carries rich formatting and
 * the plain-text flavor is not already Markdown source. Plain-text HTML or
 * Markdown-source clipboards return null so the browser default paste is left
 * untouched.
 */
export function richClipboardToMarkdown(html, plainText = '') {
  if (!html || !String(html).trim()) return null
  const plain = String(plainText || '').replace(/\r\n?/g, '\n').trim()
  if (plain && looksLikeMarkdown(plain)) return null
  if (!hasRichFormatting(String(html))) return null
  let markdown = ''
  try {
    markdown = htmlToMarkdown(html)
  } catch {
    return null
  }
  const normalized = markdown.replace(/\r\n?/g, '\n').trim()
  if (!normalized) return null
  if (plain && normalized === plain) return null
  return normalized
}

export default htmlToMarkdown
