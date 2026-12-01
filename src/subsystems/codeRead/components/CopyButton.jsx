import React from 'react'
import { Button, Tooltip, message } from 'antd'
import { CopyOutlined } from '@ant-design/icons'

async function copyText(value) {
  const text = String(value ?? '')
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

export default function CopyButton({ text, label = '复制内容' }) {
  const handleCopy = async (event) => {
    event.stopPropagation()
    try {
      await copyText(text)
      message.success('已复制到剪贴板')
    } catch {
      message.error('复制失败，请手动选择内容')
    }
  }

  return (
    <Tooltip title={label}>
      <Button
        type='text'
        size='small'
        icon={<CopyOutlined />}
        aria-label={label}
        onClick={handleCopy}
      />
    </Tooltip>
  )
}
