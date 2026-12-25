import { config } from '../infrastructure/config.js'
import * as systemRepo from '../repositories/system.js'
import { flushRooms } from './rooms/index.js'

export async function checkHealth() {
  await systemRepo.pingDb()
  return config.appVersion ? { ok: true, version: config.appVersion } : { ok: true }
}

export async function shutdownServices() {
  await flushRooms()
  await systemRepo.closeDatabase()
}
