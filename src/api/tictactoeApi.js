import { request } from './http'
import { routes } from './routes'

/**
 * Contrato do módulo Jogo da Velha da MST API.
 * O servidor valida a vez e a casa; no modo VS_COMPUTER ele já responde com a jogada do O.
 * `roundId` espelha `matchId` para o useGameRound tratar todos os jogos do mesmo jeito.
 */
export const tictactoeApi = {
  async start({ mode }) {
    const match = await request(routes.tictactoeMatches, { method: 'POST', body: { mode } })
    return match ? { ...match, roundId: match.matchId } : match
  },
  move(matchId, { row, col }) {
    return request(routes.tictactoeMove(matchId), { method: 'POST', body: { row, col } })
  },
}
