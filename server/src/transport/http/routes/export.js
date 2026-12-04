import express from 'express'
import { sanitizeFilename, tableWorkbook } from '../../../services/excelUtils.js'
import { requireUser, route } from '../middleware.js'

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

export function registerExportRoutes(app) {
  app.post('/api/export/excel', requireUser, express.json({ limit: '5mb' }), route(async (req, res) => {
    const buffer = await tableWorkbook(req.body || {})
    const filename = `${sanitizeFilename(req.body?.filename, 'export')}.xlsx`
    res.setHeader('Content-Type', XLSX_MIME)
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
    res.send(Buffer.from(buffer))
  }))
}
