import React, { useState } from 'react'
import { Drawer, message } from 'antd'
import { collectionForEntityType, ENTITY_TYPES } from '../codeReadMeta'
import RelationPanel from './RelationPanel'
import GenericViewDrawer from './GenericViewDrawer'

export default function RelationDrawer({ entityType, entityId, open, onClose }) {
  const [related, setRelated] = useState(null)

  const openRelated = (type, id) => {
    const collection = collectionForEntityType(type)
    if (!collection) {
      message.warning('该类型暂无可展开的详情页面')
      return
    }
    setRelated({ collection, id })
  }

  return (
    <>
      <Drawer
        title={`关系 · ${ENTITY_TYPES[entityType] || entityType || '对象'}`}
        open={open}
        onClose={onClose}
        width={720}
        rootClassName='code-read-drawer-root'
      >
        <RelationPanel
          entityType={entityType}
          entityId={entityId}
          editable
          onOpenEntity={openRelated}
        />
      </Drawer>
      {related ? (
        <GenericViewDrawer
          collection={related.collection}
          itemId={related.id}
          open={!!related}
          onClose={() => setRelated(null)}
        />
      ) : null}
    </>
  )
}
