import { request } from '../../api'

function queryString(params = {}) {
  const search = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return
    if (Array.isArray(value)) {
      if (value.length) search.set(key, value.join(','))
    } else {
      search.set(key, value)
    }
  })
  const text = search.toString()
  return text ? `?${text}` : ''
}

export const codeReadApi = {
  stats: () => request('/api/code-read/stats'),
  reviewList: () => request('/api/code-read/review-list'),
  network: (params) => request(`/api/code-read/network${queryString(params)}`),
  entityRelations: (type, id) =>
    request(`/api/code-read/relations/entity/${type}/${id}`),
  noteToQuestion: (id) =>
    request(`/api/code-read/notes/${id}/to-question`, { method: 'POST' }),
  addSessionNode: (id, payload) =>
    request(`/api/code-read/sessions/${id}/nodes`, { method: 'POST', body: payload }),
  removeSessionNode: (id, nodeId) =>
    request(`/api/code-read/sessions/${id}/nodes/${nodeId}`, { method: 'DELETE' }),

  list: (collection, params) =>
    request(`/api/code-read/${collection}${queryString(params)}`),
  get: (collection, id) => request(`/api/code-read/${collection}/${id}`),
  create: (collection, payload) =>
    request(`/api/code-read/${collection}`, { method: 'POST', body: payload }),
  update: (collection, id, payload) =>
    request(`/api/code-read/${collection}/${id}`, { method: 'PUT', body: payload }),
  remove: (collection, id) =>
    request(`/api/code-read/${collection}/${id}`, { method: 'DELETE' }),

  listVocab: (kind) => request(`/api/code-read/vocab/${kind}`),
  createVocab: (kind, payload) =>
    request(`/api/code-read/vocab/${kind}`, { method: 'POST', body: payload }),
  updateVocab: (kind, id, payload) =>
    request(`/api/code-read/vocab/${kind}/${id}`, { method: 'PUT', body: payload }),
  removeVocab: (kind, id) =>
    request(`/api/code-read/vocab/${kind}/${id}`, { method: 'DELETE' }),

  listRelationTypes: (graph) => request(`/api/code-read/${graph}/relation-types`),
  createRelationType: (graph, payload) =>
    request(`/api/code-read/${graph}/relation-types`, { method: 'POST', body: payload }),
  updateRelationType: (graph, id, payload) =>
    request(`/api/code-read/${graph}/relation-types/${id}`, { method: 'PUT', body: payload }),
  removeRelationType: (graph, id) =>
    request(`/api/code-read/${graph}/relation-types/${id}`, { method: 'DELETE' }),

  listRelations: (graph, params) =>
    request(`/api/code-read/${graph}/relations${queryString(params)}`),
  createRelation: (graph, payload) =>
    request(`/api/code-read/${graph}/relations`, { method: 'POST', body: payload }),
  getRelation: (graph, id) => request(`/api/code-read/${graph}/relations/${id}`),
  updateRelation: (graph, id, payload) =>
    request(`/api/code-read/${graph}/relations/${id}`, { method: 'PUT', body: payload }),
  removeRelation: (graph, id) =>
    request(`/api/code-read/${graph}/relations/${id}`, { method: 'DELETE' }),

  listTags: (params) => request(`/api/code-read/tags${queryString(params)}`),
  createTag: (payload) =>
    request('/api/code-read/tags', { method: 'POST', body: payload }),
  renameTag: (id, payload) =>
    request(`/api/code-read/tags/${id}`, { method: 'PUT', body: payload }),
  removeTag: (id) => request(`/api/code-read/tags/${id}`, { method: 'DELETE' }),
  cleanupTags: () => request('/api/code-read/tags/orphans', { method: 'DELETE' }),
}

export default codeReadApi
