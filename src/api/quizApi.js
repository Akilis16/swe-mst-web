import { request } from './http'
import { routes } from './routes'

/**
 * Contrato do módulo Quiz da MST API.
 * As perguntas vêm uma a uma, sem gabarito; a correção volta na resposta de cada
 * alternativa e a nota só existe depois de `finish`.
 * `roundId` espelha `attemptId` e `finish` marca `finished` para o useGameRound.
 */
export const quizApi = {
  async start() {
    const attempt = await request(routes.quizAttempts, { method: 'POST', body: {} })
    return attempt ? { ...attempt, roundId: attempt.attemptId } : attempt
  },
  next(attemptId) {
    return request(routes.quizNextQuestion(attemptId))
  },
  answer(attemptId, { questionId, optionId }) {
    return request(routes.quizAnswer(attemptId), { method: 'POST', body: { questionId, optionId } })
  },
  async finish(attemptId) {
    const result = await request(routes.quizFinish(attemptId), { method: 'POST' })
    return result ? { ...result, finished: true } : result
  },
}
