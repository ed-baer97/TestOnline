import crypto from 'node:crypto'
import os from 'node:os'

const KEY_LENGTH = 32

function createSemaphore(limit) {
  let active = 0
  const queue = []

  function release() {
    active -= 1
    const next = queue.shift()
    if (next) next()
  }

  return async function run(fn) {
    if (active >= limit) {
      await new Promise((resolve) => queue.push(resolve))
    }
    active += 1
    try {
      return await fn()
    } finally {
      release()
    }
  }
}

const bulkLimit = Math.max(2, Math.min(6, (os.availableParallelism?.() || 4) - 1))
const runBulkScrypt = createSemaphore(bulkLimit)

function scrypt(password, salt, length) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(String(password), salt, length, (error, key) => (error ? reject(error) : resolve(key)))
  })
}

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16)
  const hash = await scrypt(password, salt, KEY_LENGTH)
  return `scrypt$${salt.toString('base64url')}$${hash.toString('base64url')}`
}

export async function hashPasswordBulk(password) {
  return runBulkScrypt(() => hashPassword(password))
}

export async function verifyPassword(password, stored) {
  const parts = String(stored || '').split('$')
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false
  const salt = Buffer.from(parts[1], 'base64url')
  const expected = Buffer.from(parts[2], 'base64url')
  const actual = await scrypt(password, salt, expected.length)
  if (actual.length !== expected.length) return false
  return crypto.timingSafeEqual(actual, expected)
}

let dummyHashPromise = null
export async function verifyDummyPassword(password) {
  if (!dummyHashPromise) dummyHashPromise = hashPassword('dummy-timing-guard-secret')
  const dummy = await dummyHashPromise
  await verifyPassword(password, dummy)
}

export function timingSafeStringEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false
  const a = Buffer.from(left, 'utf8')
  const b = Buffer.from(right, 'utf8')
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}
