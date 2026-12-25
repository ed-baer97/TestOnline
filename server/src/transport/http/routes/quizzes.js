import express from 'express'
import { sanitizeFilename } from '../../../services/excelUtils.js'
import { createQuizForActor, deleteQuizForActor, getQuizForActor, listQuizzesForActor, updateQuizForActor } from '../../../services/quizzes.js'
import { questionsFromXlsx, quizStatsToXlsx, quizToXlsx, templateWorkbook } from '../../../services/quizExcel.js'
import { listResults, quizStatsForActor, statsOverview } from '../../../services/stats.js'
import { requireHost, requireQuizAuthor, route } from '../middleware.js'

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

export function registerQuizRoutes(app) {
  app.get('/api/stats', requireHost, route(async (req, res) => {
    res.json(await statsOverview(req.userId))
  }))

  app.get('/api/quizzes/:id/stats/export', requireQuizAuthor, route(async (req, res) => {
    const stats = await quizStatsForActor(req.user, req.params.id)
    if (!stats) {
      res.status(404).json({ error: 'Квиз не найден' })
      return
    }
    const lang = req.query.lang === 'kk' ? 'kk' : 'ru'
    const buffer = await quizStatsToXlsx(stats, lang)
    const filename = `${sanitizeFilename(stats.title, 'quiz')}-statistika.xlsx`
    res.setHeader('Content-Type', XLSX_MIME)
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
    res.send(Buffer.from(buffer))
  }))

  app.get('/api/quizzes/:id/stats', requireQuizAuthor, route(async (req, res) => {
    const stats = await quizStatsForActor(req.user, req.params.id)
    if (!stats) {
      res.status(404).json({ error: 'Квиз не найден' })
      return
    }
    res.json(stats)
  }))

  app.get('/api/template', requireQuizAuthor, route(async (req, res) => {
    const lang = req.query.lang === 'kk' ? 'kk' : 'ru'
    const buffer = await templateWorkbook(lang)
    res.setHeader('Content-Type', XLSX_MIME)
    res.setHeader('Content-Disposition', 'attachment; filename="testonline-shablon.xlsx"')
    res.send(Buffer.from(buffer))
  }))

  app.get('/api/quizzes', requireQuizAuthor, route(async (req, res) => {
    res.json({ quizzes: await listQuizzesForActor(req.user, req.query.audience) })
  }))

  app.get('/api/quizzes/:id/export', requireQuizAuthor, route(async (req, res) => {
    const quiz = await getQuizForActor(req.params.id, req.user)
    if (!quiz) {
      res.status(404).json({ error: 'Квиз не найден' })
      return
    }
    const lang = req.query.lang === 'kk' ? 'kk' : 'ru'
    const buffer = await quizToXlsx(quiz, lang)
    const filename = `${sanitizeFilename(quiz.title, 'quiz')}.xlsx`
    res.setHeader('Content-Type', XLSX_MIME)
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
    res.send(Buffer.from(buffer))
  }))

  app.get('/api/quizzes/:id', requireQuizAuthor, route(async (req, res) => {
    const quiz = await getQuizForActor(req.params.id, req.user)
    if (!quiz) {
      res.status(404).json({ error: 'Квиз не найден' })
      return
    }
    res.json(quiz)
  }))

  app.post('/api/import', requireQuizAuthor, express.raw({ type: ['application/octet-stream', XLSX_MIME], limit: '2mb' }), async (req, res) => {
    try {
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        res.status(400).json({ error: 'Файл пустой' })
        return
      }
      res.json({ questions: await questionsFromXlsx(req.body) })
    } catch (error) {
      res.status(error.status || 400).json({
        error: error.status ? error.message : 'Не удалось прочитать файл. Нужен Excel .xlsx',
      })
    }
  })

  app.post('/api/quizzes', requireQuizAuthor, route(async (req, res) => {
    res.status(201).json(await createQuizForActor(req.user, req.body))
  }))

  app.put('/api/quizzes/:id', requireQuizAuthor, route(async (req, res) => {
    const quiz = await updateQuizForActor(req.params.id, req.user, req.body)
    if (!quiz) {
      res.status(404).json({ error: 'Квиз не найден' })
      return
    }
    res.json(quiz)
  }))

  app.delete('/api/quizzes/:id', requireQuizAuthor, route(async (req, res) => {
    if (!(await deleteQuizForActor(req.params.id, req.user))) {
      res.status(404).json({ error: 'Квиз не найден' })
      return
    }
    res.json({ ok: true })
  }))

  app.get('/api/results', requireHost, route(async (req, res) => {
    res.json({ results: await listResults(req.userId) })
  }))
}
