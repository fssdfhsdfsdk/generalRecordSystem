import React from 'react'
import { Tooltip } from 'antd'

export function httpUrl(value) {
  const raw = String(value || '').trim()
  if (!raw) return ''
  try {
    const parsed = new URL(raw)
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed.href : ''
  } catch {
    return ''
  }
}

export default function UrlLink({ value, label = '打开链接', className = '' }) {
  const raw = String(value || '').trim()
  const href = httpUrl(raw)
  if (!href) return <span className={className}>{raw}</span>
  return (
    <Tooltip title={raw}>
      <a
        className={`code-read-url-link ${className}`.trim()}
        href={href}
        target='_blank'
        rel='noreferrer noopener'
        onClick={(event) => event.stopPropagation()}
      >
        {label}
      </a>
    </Tooltip>
  )
}
