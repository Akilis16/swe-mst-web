import { request } from './http'
import { routes } from './routes'

/**
 * Contrato do módulo Sudoku da MST API.
 * O servidor sorteia o puzzle e confere cada casa; a solução só sai em `reveal`,
 * que abandona a sessão sem pontuação. `roundId` espelha `attemptId`.
 */
export const sudokuApi = {
  async start({ difficulty, timeLimitSeconds }) {
    const attempt = await request(routes.sudokuAttempts, {
      method: 'POST',
      body: { difficulty, timeLimitSeconds },
    })
    return attempt ? { ...attempt, roundId: attempt.attemptId } : attempt
  },
  /** `value` ausente apaga a casa. */
  entry(attemptId, { cellIdx, value }) {
    const body = value === undefined || value === null ? { cellIdx } : { cellIdx, value }
    return request(routes.sudokuEntry(attemptId), { method: 'POST', body })
  },
  async reveal(attemptId) {
    const result = await request(routes.sudokuReveal(attemptId), { method: 'POST' })
    return result ? { ...result, finished: true } : result
  },
}
