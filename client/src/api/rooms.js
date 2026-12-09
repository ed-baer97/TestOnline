import { request } from './http.js'

export const roomsApi = {
  createRoom: (body) => request('/api/rooms', { method: 'POST', body: JSON.stringify(typeof body === 'string' ? { quizId: body } : body) }),
  liveQuizzes: () => request('/api/learn/live'),
  room: (code) => request(`/api/rooms/${code}`),
  hostRoom: (code, token) => request(`/api/rooms/${code}/host`, { headers: { 'X-Room-Token': token } }),
  advanceRoom: (code, hostToken) => request(`/api/rooms/${code}/advance`, { method: 'POST', body: JSON.stringify({ hostToken }) }),
  joinRoom: (code, body) => request(`/api/rooms/${code}/join`, { method: 'POST', body: JSON.stringify(body) }),
  playRoom: (code, token) => request(`/api/rooms/${code}/play`, { headers: { 'X-Room-Token': token } }),
  answerRoom: (code, playerToken, optionIndex) => request(`/api/rooms/${code}/answer`, { method: 'POST', body: JSON.stringify({ playerToken, optionIndex }) }),
  network: () => request('/api/network'),
}
