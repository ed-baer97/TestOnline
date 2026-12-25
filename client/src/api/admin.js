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
  seedCatalog: () => request('/api/admin/catalog', {
    method: 'POST',
    body: JSON.stringify({}),
  }),
  districts: () => request('/api/admin/districts'),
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
  hosts: (regionId) => {
    const query = regionId ? `?regionId=${encodeURIComponent(regionId)}` : ''
    return request(`/api/admin/hosts${query}`)
  },
  createHost: (body) => request('/api/admin/hosts', { method: 'POST', body: JSON.stringify(body) }),
  updateHost: (id, body) => request(`/api/admin/hosts/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteHost: (id) => request(`/api/admin/hosts/${id}`, { method: 'DELETE' }),
  organizations: () => request('/api/admin/organizations'),
  schoolsTemplate: (lang) => requestBlob(`/api/admin/organizations/template${lang === 'kk' ? '?lang=kk' : ''}`),
  importSchools: (file) => {
    if (!/\.xlsx$/i.test(file?.name || '')) return Promise.reject(new Error('Нужен файл Excel .xlsx'))
    if (file.size > 5 * 1024 * 1024) return Promise.reject(new Error('Файл больше 5 МБ'))
    return request('/api/admin/organizations/import', {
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
  structure: () => request('/api/admin/structure'),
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
  employeeGroups: () => request('/api/admin/employee-groups'),
  createEmployeeGroup: (body) => request('/api/admin/employee-groups', { method: 'POST', body: JSON.stringify(body) }),
  updateEmployeeGroup: (id, body) => request(`/api/admin/employee-groups/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteEmployeeGroup: (id) => request(`/api/admin/employee-groups/${id}`, { method: 'DELETE' }),
  employees: (params = {}) => {
    const query = new URLSearchParams()
    for (const [key, value] of Object.entries(params)) if (value !== '' && value != null) query.set(key, String(value))
    const suffix = query.toString()
    return request(`/api/admin/employees${suffix ? `?${suffix}` : ''}`)
  },
  importEmployees: (file, options = {}) => {
    if (!/\.xlsx$/i.test(file?.name || '')) return Promise.reject(new Error('Нужен файл Excel .xlsx'))
    if (file.size > 5 * 1024 * 1024) return Promise.reject(new Error('Файл больше 5 МБ'))
    const query = new URLSearchParams()
    if (options.employeeGroupId) query.set('employeeGroupId', options.employeeGroupId)
    const suffix = query.toString()
    return request(`/api/admin/employees/import${suffix ? `?${suffix}` : ''}`, {
      method: 'POST',
      body: file,
      headers: { 'Content-Type': 'application/octet-stream' },
    })
  },
  bulkEmployees: (body) => request('/api/admin/employees/bulk', { method: 'POST', body: JSON.stringify(body) }),
  exportEmployeesExcel: (body) => requestBlob('/api/admin/employees/export', { method: 'POST', body: JSON.stringify(body) }),
  exportExistingEmployeesExcel: (params = {}) => {
    const query = new URLSearchParams()
    for (const [key, value] of Object.entries(params)) if (value !== '' && value != null) query.set(key, String(value))
    const suffix = query.toString()
    return requestBlob(`/api/admin/employees/export${suffix ? `?${suffix}` : ''}`)
  },
  createEmployee: (body) => request('/api/admin/employees', { method: 'POST', body: JSON.stringify(body) }),
  updateEmployee: (id, body) => request(`/api/admin/employees/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteEmployee: (id) => request(`/api/admin/employees/${id}`, { method: 'DELETE' }),
  employeeStats: (regionId) => {
    const query = regionId ? `?regionId=${encodeURIComponent(regionId)}` : ''
    return request(`/api/admin/employee-stats${query}`)
  },
}
