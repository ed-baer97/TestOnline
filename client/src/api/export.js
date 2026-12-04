import { requestBlob } from './http.js'

export const exportApi = {
  exportTableExcel: (body) => requestBlob('/api/export/excel', { method: 'POST', body: JSON.stringify(body) }),
}
