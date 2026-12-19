import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { App as AntApp } from 'antd'
import { api } from '../api'
import { docApi } from '../subsystems/docs/api'

const AppDataContext = createContext({
  types: [],
  typesLoading: true,
  reloadTypes: () => {},
  docTypes: [],
  docTypesLoading: true,
  reloadDocTypes: () => {},
  recordChainTypes: [],
  reloadRecordChainTypes: () => {},
})

export function useAppData() {
  return useContext(AppDataContext)
}

export function AppDataProvider({ children }) {
  const { message } = AntApp.useApp()
  const [types, setTypes] = useState([])
  const [typesLoading, setTypesLoading] = useState(true)
  const [docTypes, setDocTypes] = useState([])
  const [docTypesLoading, setDocTypesLoading] = useState(true)
  const [recordChainTypes, setRecordChainTypes] = useState([])

  const reloadTypes = useCallback(async () => {
    try {
      const data = await api.listTypes()
      setTypes(data.types)
      return data.types
    } catch (error) {
      message.error(error.message)
      return []
    } finally {
      setTypesLoading(false)
    }
  }, [message])

  const reloadDocTypes = useCallback(async () => {
    try {
      const data = await docApi.listTypes()
      setDocTypes(data.types)
      return data.types
    } catch (error) {
      message.error(error.message)
      return []
    } finally {
      setDocTypesLoading(false)
    }
  }, [message])

  const reloadRecordChainTypes = useCallback(async () => {
    try {
      const data = await api.listRecordChainTypes()
      setRecordChainTypes(data.types || [])
      return data.types || []
    } catch (error) {
      message.error(error.message)
      return []
    }
  }, [message])

  useEffect(() => {
    reloadTypes()
    reloadDocTypes()
    reloadRecordChainTypes()
  }, [reloadTypes, reloadDocTypes, reloadRecordChainTypes])

  const value = useMemo(
    () => ({
      types,
      typesLoading,
      reloadTypes,
      docTypes,
      docTypesLoading,
      reloadDocTypes,
      recordChainTypes,
      reloadRecordChainTypes,
    }),
    [
      types,
      typesLoading,
      reloadTypes,
      docTypes,
      docTypesLoading,
      reloadDocTypes,
      recordChainTypes,
      reloadRecordChainTypes,
    ],
  )

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>
}
