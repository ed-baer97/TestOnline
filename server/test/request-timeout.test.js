import assert from 'node:assert/strict'
import http from 'node:http'
import test from 'node:test'
import { holdServerRequestTimeout } from '../src/transport/http/requestTimeout.js'

function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)))
}

function drip(port, { bytes, pauseMs }) {
  return new Promise((resolve) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port,
      method: 'PUT',
      path: '/video',
      headers: { 'content-length': String(bytes) },
    }, (res) => {
      res.resume()
      res.on('end', () => resolve({ status: res.statusCode }))
    })
    req.on('error', (error) => resolve({ error: error.code || error.message }))
    const chunk = Math.ceil(bytes / 4)
    let sent = 0
    const timer = setInterval(() => {
      const n = Math.min(chunk, bytes - sent)
      req.write(Buffer.alloc(n, 1))
      sent += n
      if (sent >= bytes) {
        clearInterval(timer)
        req.end()
      }
    }, pauseMs)
    setTimeout(() => resolve({ error: 'hang' }), pauseMs * 8 + 1000)
  })
}

test('непрерывная загрузка дольше requestTimeout доходит, соседний запрос без удержания — нет', async () => {
  const server = http.createServer({ requestTimeout: 300, connectionsCheckingInterval: 50 }, (req, res) => {
    const release = holdServerRequestTimeout(req, 5_000)
    res.on('close', release)
    req.on('data', () => {})
    req.on('end', () => res.end('ok'))
  })
  const port = await listen(server)
  try {
    assert.equal(server.requestTimeout, 300)
    const uploaded = await drip(port, { bytes: 400, pauseMs: 200 })
    assert.deepEqual(uploaded, { status: 200 })
    assert.equal(server.requestTimeout, 300)

    const plain = http.createServer({ requestTimeout: 300, connectionsCheckingInterval: 50 }, (req, res) => {
      req.on('data', () => {})
      req.on('end', () => res.end('ok'))
    })
    const plainPort = await listen(plain)
    try {
      const blocked = await drip(plainPort, { bytes: 400, pauseMs: 200 })
      assert.ok(blocked.status === 408 || blocked.error, JSON.stringify(blocked))
      assert.notEqual(blocked.status, 200)
    } finally {
      plain.close()
    }
  } finally {
    server.close()
  }
})

test('два удержания возвращают прежний requestTimeout только после обоих', () => {
  const server = { requestTimeout: 60_000 }
  const req = { socket: { server } }
  const first = holdServerRequestTimeout(req, 600_000)
  const second = holdServerRequestTimeout(req, 600_000)
  assert.equal(server.requestTimeout, 600_000)
  first()
  assert.equal(server.requestTimeout, 600_000)
  second()
  assert.equal(server.requestTimeout, 60_000)
  second()
  assert.equal(server.requestTimeout, 60_000)
})
