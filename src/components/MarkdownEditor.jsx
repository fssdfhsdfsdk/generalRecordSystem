import React, { useEffect, useRef, useState } from 'react'
import { EyeOutlined, FormOutlined } from '@ant-design/icons'
import { Input, Tabs } from 'antd'
import Markdown from './Markdown'
import { richClipboardToMarkdown } from '../markdownClipboard'

export default function MarkdownEditor({
  value = '',
  onChange,
  placeholder = '支持 Markdown，可输入表格、代码块、列表……',
  minRows = 6,
}) {
  const [activeKey, setActiveKey] = useState('write')
  const pendingCursorRef = useRef(null)
  const text = value || ''

  useEffect(() => {
    const pending = pendingCursorRef.current
    if (!pending) return
    pendingCursorRef.current = null
    const { element, position } = pending
    if (element && element.isConnected) {
      element.focus()
      element.setSelectionRange(position, position)
    }
  }, [text])

  const handlePaste = (event) => {
    const clipboard = event.clipboardData
    if (!clipboard) return
    const html = clipboard.getData('text/html')
    if (!html) return
    const markdown = richClipboardToMarkdown(html, clipboard.getData('text/plain'))
    if (markdown == null) return
    event.preventDefault()
    const element = event.target
    const start =
      typeof element?.selectionStart === 'number' ? element.selectionStart : text.length
    const end =
      typeof element?.selectionEnd === 'number' ? element.selectionEnd : start
    let inserted = false
    try {
      element?.focus?.()
      inserted = document.execCommand('insertText', false, markdown)
    } catch {
      inserted = false
    }
    if (inserted) return
    const nextValue = `${text.slice(0, start)}${markdown}${text.slice(end)}`
    onChange?.(nextValue)
    pendingCursorRef.current = { element, position: start + markdown.length }
  }

  return (
    <div className="md-editor">
      <Tabs
        size="small"
        activeKey={activeKey}
        onChange={setActiveKey}
        className="md-editor-tabs"
        items={[
          {
            key: 'write',
            label: (
              <span>
                <FormOutlined /> 编写
              </span>
            ),
            children: (
              <Input.TextArea
                value={text}
                onChange={(event) => onChange?.(event.target.value)}
                onPaste={handlePaste}
                placeholder={placeholder}
                autoSize={{ minRows, maxRows: 20 }}
                className="md-textarea"
              />
            ),
          },
          {
            key: 'preview',
            label: (
              <span>
                <EyeOutlined /> 预览
              </span>
            ),
            children: (
              <div className="md-preview">
                <Markdown value={text} empty="预览区为空，切换到「编写」开始输入。" />
              </div>
            ),
          },
        ]}
      />
      <div className="md-editor-foot">
        <span>{text.length.toLocaleString()} 字符</span>
        <span>支持 GFM 表格 / 任务列表 / 代码块</span>
      </div>
    </div>
  )
}
