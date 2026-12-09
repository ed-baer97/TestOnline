// requestTimeout — крайний срок приёма всего тела. req.setTimeout его не сдвигает:
// даже непрерывная загрузка обрывается 408, когда срок вышел.
// Пока идёт ролик, срок сервера поднимается и возвращается после закрытия ответа.
const uploads = new WeakMap()

export const VIDEO_UPLOAD_MS = 10 * 60 * 1000

export function holdServerRequestTimeout(req, timeoutMs) {
  const server = req.socket?.server
  if (!server || typeof server.requestTimeout !== 'number') return () => {}
  let state = uploads.get(server)
  if (!state) {
    state = { n: 0, base: server.requestTimeout }
    uploads.set(server, state)
  }
  if (state.n === 0) state.base = server.requestTimeout
  state.n += 1
  if (timeoutMs > server.requestTimeout) server.requestTimeout = timeoutMs
  let released = false
  return () => {
    if (released) return
    released = true
    state.n -= 1
    if (state.n <= 0) {
      state.n = 0
      server.requestTimeout = state.base
    }
  }
}
