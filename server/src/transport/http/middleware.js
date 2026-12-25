import express from 'express'
import { config } from '../../infrastructure/config.js'
import { readSession } from '../../infrastructure/session.js'
import { sessionProfile } from '../../services/accounts.js'
import { bootAdmin } from '../../services/bootstrap.js'

export function securityHeaders() {
  return (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' ws: wss:; font-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'self'",
    )
    if (config.cookieSecure) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
    }
    next()
  }
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

function isLoopbackHost(hostname) {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1'
}

export function csrfProtection() {
  return (req, res, next) => {
    if (!MUTATING_METHODS.has(req.method)) return next()
    const fetchSite = String(req.get('sec-fetch-site') || '').trim().toLowerCase()
    if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
      res.status(403).json({ error: 'Недопустимый источник запроса' })
      return
    }
    const origin = req.get('origin')
    if (origin && !fetchSite) {
      let originUrl
      try {
        originUrl = new URL(origin)
      } catch {
        res.status(403).json({ error: 'Недопустимый источник запроса' })
        return
      }
      const host = String(req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim()
      if (host && originUrl.host !== host) {
        const reqHostname = host.split(':')[0]
        const devLoopback = process.env.NODE_ENV !== 'production'
          && isLoopbackHost(originUrl.hostname)
          && isLoopbackHost(reqHostname)
        if (!devLoopback) {
          res.status(403).json({ error: 'Недопустимый источник запроса' })
          return
        }
      }
    }
    next()
  }
}

// Запросы Socket.io, которые дошли до express (например, когда приложение — функция хостинга), отдаются движку io.
export function socketBridge(io) {
  return (req, res, next) => {
    if (!(req.url || '').startsWith('/socket.io')) return next()
    io.engine.handleRequest(req, res)
  }
}

// Большие JSON-запросы разбираются в самом маршруте, уже после проверки входа.
function defersLargeJson(req) {
  if (req.method !== 'POST' && req.method !== 'PATCH') return false
  const path = (req.originalUrl || req.url || '').split('?')[0]
  if (req.method === 'POST' && (
    path === '/api/admin/lessons'
    || path === '/api/admin/learners/bulk'
    || path === '/api/admin/learners/export'
    || path === '/api/admin/employees/bulk'
    || path === '/api/admin/employees/export'
    || path === '/api/export/excel'
  )) return true
  return req.method === 'PATCH' && /^\/api\/admin\/lessons\/[^/]+$/.test(path)
}

// Остальным запросам хватает 256 КБ. Большие JSON-тела сюда не попадают.
export function jsonBody() {
  const smallJson = express.json({ limit: '256kb' })
  return (req, res, next) => {
    if (defersLargeJson(req)) return next()
    return smallJson(req, res, next)
  }
}

// До первого ответа API создаются суперадмин и демо-урок (один раз на процесс).
export function bootstrap() {
  return (req, res, next) => {
    if ((req.url || '').startsWith('/socket.io')) return next()
    bootAdmin().then(() => next()).catch((error) => {
      console.error(error)
      if (!res.headersSent) res.status(500).json({ error: 'Ошибка сервера' })
    })
  }
}

async function loadUser(req, res) {
  const session = readSession(req.cookies.session)
  const user = session?.userId ? await sessionProfile(session) : null
  if (!user) {
    res.status(401).json({ error: 'Нужен вход' })
    return null
  }
  req.user = user
  req.userId = user.id
  return user
}

export function requireUser(req, res, next) {
  loadUser(req, res).then((user) => {
    if (user) next()
  }).catch((error) => {
    console.error(error)
    if (!res.headersSent) res.status(500).json({ error: 'Ошибка сервера' })
  })
}

function guardRole(allowed) {
  return (req, res, next) => {
    loadUser(req, res).then((user) => {
      if (!user) return
      if (!allowed.includes(user.role)) {
        res.status(403).json({ error: 'Недостаточно прав' })
        return
      }
      next()
    }).catch((error) => {
      console.error(error)
      if (!res.headersSent) res.status(500).json({ error: 'Ошибка сервера' })
    })
  }
}

export const requireHost = guardRole(['host'])

// Квизы платформы и регионов создают суперглавный и админ региона. Ведущий по-прежнему ведёт свои.
export const requireQuizAuthor = guardRole(['host', 'super', 'regional'])

export const requireStaffOrHost = guardRole(['super', 'regional', 'org', 'host'])

export function route(handler) {
  return (req, res) => {
    Promise.resolve(handler(req, res)).catch((error) => {
      if (!error.status || error.status >= 500) console.error(error)
      if (!res.headersSent) res.status(error.status || 500).json({ error: error.status ? error.message : 'Ошибка сервера' })
    })
  }
}
