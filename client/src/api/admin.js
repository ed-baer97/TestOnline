import { request, requestBlob } from './http.js'

export const adminApi = {
  dashboard: () => request('/api/admin/dashboard'),
  platformStats: (regionId) => {
    const query = regionId ? `?regionId=${encodeURIComponent(regionId)}` : ''
    return request(`/api/admin/platform-stats${query}`)
  },
  lessonOrgPeople: (lessonId, organizationId) => request(`/api/admin/platform-stats/people?lessonId=${encodeURIComponent(lessonId)}&organizationId=${encodeURIComponent(organizationId)}`),
  orgStats: (organizationId) => {
    const query = organizationId ? `?organizationId=${encodeURIComponent(organizationId)}` : ''
    return request(`/api/admin/org-stats${query}`)
  },
  seedCatalog: (regionId) => request('/api/admin/catalog', {
    method: 'POST',
    body: JSON.stringify(regionId ? { regionId } : {}),
  }),
  districts: (regionId) => {
    const query = regionId ? `?regionId=${encodeURIComponent(regionId)}` : ''
    return request(`/api/admin/districts${query}`)
  },
  createDistrict: (body) => request('/api/admin/districts', { method: 'POST', body: JSON.stringify(body) }),
  deleteDistrict: (id) => request(`/api/admin/districts/${id}`, { method: 'DELETE' }),
  regions: () => request('/api/admin/regions'),
  createRegion: (body) => request('/api/admin/regions', { method: 'POST', body: JSON.stringify(body) }),
  updateRegion: (id, body) => request(`/api/admin/regions/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteRegion: (id) => request(`/api/admin/regions/${id}`, { method: 'DELETE' }),
  regionalAdmins: () => request('/api/admin/regional-admins'),
  createRegionalAdmin: (body) => request('/api/admin/regional-admins', { method: 'POST', body: JSON.stringify(body) }),
  updateRegionalAdmin: (id, body) => request(`/api/admin/regional-admins/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteRegionalAdmin: (id) => request(`/api/admin/regional-admins/${id}`, { method: 'DELETE' }),
  organizations: (regionId) => {
    const query = regionId ? `?regionId=${encodeURIComponent(regionId)}` : ''
    return request(`/api/admin/organizations${query}`)
  },
  schoolsTemplate: (lang) => requestBlob(`/api/admin/organizations/template${lang === 'kk' ? '?lang=kk' : ''}`),
  importSchools: (regionId, file) => {
    if (!/\.xlsx$/i.test(file?.name || '')) return Promise.reject(new Error('Нужен файл Excel .xlsx'))
    if (file.size > 5 * 1024 * 1024) return Promise.reject(new Error('Файл больше 5 МБ'))
    const query = regionId ? `?regionId=${encodeURIComponent(regionId)}` : ''
    return request(`/api/admin/organizations/import${query}`, {
      method: 'POST',
      body: file,
      headers: { 'Content-Type': 'application/octet-stream' },
    })
  },
  launchTargets: () => request('/api/admin/launch-targets'),
  launchQuizzes: () => request('/api/admin/launch-quizzes'),
  createOrganization: (body) => request('/api/admin/organizations', { method: 'POST', body: JSON.stringify(body) }),
  updateOrganization: (id, body) => request(`/api/admin/organizations/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteOrganization: (id) => request(`/api/admin/organizations/${id}`, { method: 'DELETE' }),
  orgAdmins: () => request('/api/admin/org-admins'),
  createOrgAdmin: (body) => request('/api/admin/org-admins', { method: 'POST', body: JSON.stringify(body) }),
  updateOrgAdmin: (id, body) => request(`/api/admin/org-admins/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteOrgAdmin: (id) => request(`/api/admin/org-admins/${id}`, { method: 'DELETE' }),
  orgRequests: (regionId) => {
    const query = regionId ? `?regionId=${encodeURIComponent(regionId)}` : ''
    return request(`/api/admin/org-requests${query}`)
  },
  approveOrgRequest: (id) => request(`/api/admin/org-requests/${id}/approve`, { method: 'POST' }),
  rejectOrgRequest: (id) => request(`/api/admin/org-requests/${id}`, { method: 'DELETE' }),
  structure: (organizationId) => {
    const query = organizationId ? `?organizationId=${encodeURIComponent(organizationId)}` : ''
    return request(`/api/admin/structure${query}`)
  },
  learnerTargets: () => request('/api/admin/learners/targets'),
  createTrack: (body) => request('/api/admin/tracks', { method: 'POST', body: JSON.stringify(body) }),
  updateTrack: (id, body) => request(`/api/admin/tracks/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteTrack: (id) => request(`/api/admin/tracks/${id}`, { method: 'DELETE' }),
  createClass: (body) => request('/api/admin/classes', { method: 'POST', body: JSON.stringify(body) }),
  updateClass: (id, body) => request(`/api/admin/classes/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteClass: (id) => request(`/api/admin/classes/${id}`, { method: 'DELETE' }),
  learners: (params = {}) => {
    const query = new URLSearchParams()
    for (const [key, value] of Object.entries(params)) if (value !== '' && value != null) query.set(key, String(value))
    const suffix = query.toString()
    return request(`/api/admin/learners${suffix ? `?${suffix}` : ''}`)
  },
  importLearners: (file, options = {}) => {
    if (!/\.xlsx$/i.test(file?.name || '')) return Promise.reject(new Error('Нужен файл Excel .xlsx'))
    if (file.size > 5 * 1024 * 1024) return Promise.reject(new Error('Файл больше 5 МБ'))
    const query = new URLSearchParams()
    if (options.organizationId) query.set('organizationId', options.organizationId)
    if (options.classId) query.set('classId', options.classId)
    const suffix = query.toString()
    return request(`/api/admin/learners/import${suffix ? `?${suffix}` : ''}`, {
      method: 'POST',
      body: file,
      headers: { 'Content-Type': 'application/octet-stream' },
    })
  },
  bulkLearners: (body) => request('/api/admin/learners/bulk', { method: 'POST', body: JSON.stringify(body) }),
  exportLearnersExcel: (body) => requestBlob('/api/admin/learners/export', { method: 'POST', body: JSON.stringify(body) }),
  exportExistingLearnersExcel: (params = {}) => {
    const query = new URLSearchParams()
    for (const [key, value] of Object.entries(params)) if (value !== '' && value != null) query.set(key, String(value))
    const suffix = query.toString()
    return requestBlob(`/api/admin/learners/export${suffix ? `?${suffix}` : ''}`)
  },
  createLearner: (body) => request('/api/admin/learners', { method: 'POST', body: JSON.stringify(body) }),
  updateLearner: (id, body) => request(`/api/admin/learners/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteLearner: (id) => request(`/api/admin/learners/${id}`, { method: 'DELETE' }),
}
