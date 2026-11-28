import { request } from './http'
import { routes } from './routes'

/**
 * Sessões de jogo genéricas da MST API.
 * Os jogos abrem a própria sessão nos seus endpoints (tictactoeApi, quizApi,
 * sudokuApi, memoryApi, hangmanApi, game2048Api); aqui ficam a abertura
 * genérica (`{ gameSlug }`), consulta, encerramento, abandono e histórico.
 * A pontuação nunca vai no corpo: o servidor calcula ao encerrar.
 */
export const sessionsApi = {
  open(body) {
    return request(routes.playSessions, { method: 'POST', body })
  },
  get(id) {
    return request(routes.playSession(id))
  },
  finish(id) {
    return request(routes.finishSession(id), { method: 'POST' })
  },
  abandon(id) {
    return request(routes.abandonSession(id), { method: 'POST' })
  },
  mine(params = {}) {
    const query = new URLSearchParams()
    if (params.page) query.set('page', String(params.page))
    if (params.size) query.set('size', String(params.size))
    const suffix = query.toString() ? `?${query}` : ''
    return request(`${routes.myPlaySessions}${suffix}`)
  },
}
