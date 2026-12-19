import React, { useEffect, useState } from 'react'
import { App as AntApp, Button, Drawer, Empty, Skeleton } from 'antd'
import { api } from '../../../api'
import { formatShortDate } from '../../../utils'
import TitleText from '../../../components/TitleText'
import RecordChainViewDrawer from './RecordChainViewDrawer'

export default function RecordChainsDrawer({ open, recordId, recordTitle, onClose, onChanged }) {
  const { message } = AntApp.useApp()
  const [chains, setChains] = useState([])
  const [loading, setLoading] = useState(false)
  const [viewChainId, setViewChainId] = useState(null)

  useEffect(() => {
    if (!open || !recordId) return undefined
    let alive = true
    setLoading(true)
    api.listRecordChains({ recordId })
      .then((data) => { if (alive) setChains(data.record_chains || []) })
      .catch((error) => { if (alive) message.error(error.message) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [open, recordId, message])

  return (
    <>
      <Drawer
        open={open}
        onClose={onClose}
        width={480}
        title="所属记录链"
      >
        {recordTitle ? <div className="muted-text chain-drawer-subject">{recordTitle}</div> : null}
        {loading ? <Skeleton active paragraph={{ rows: 4 }} /> : (
          chains.length ? (
            <div className="record-chain-record-list">
              {chains.map((chain) => (
                <button
                  key={chain.id}
                  type="button"
                  className="record-chain-record-item"
                  onClick={() => setViewChainId(chain.id)}
                >
                  <span className="record-chain-record-title">
                    <TitleText text={chain.title} maxChars={40} />
                  </span>
                  <span className="record-chain-record-meta">
                    {chain.type_name} · {formatShortDate(chain.updated_at)}
                  </span>
                </button>
              ))}
            </div>
          ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="该记录尚未加入任何记录链" />
        )}
      </Drawer>
      {viewChainId ? (
        <RecordChainViewDrawer
          open
          chainId={viewChainId}
          onClose={() => setViewChainId(null)}
          onDeleted={() => {
            setViewChainId(null)
            onChanged?.()
          }}
        />
      ) : null}
    </>
  )
}
