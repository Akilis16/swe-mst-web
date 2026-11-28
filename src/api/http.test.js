import { ApiError, request } from './http'
import { routes } from './routes'
import { sessionsApi } from './sessionsApi'
import { listGames } from './gamesApi'
import { game2048Api } from './game2048Api'
import { tictactoeApi } from './tictactoeApi'
import { quizApi } from './quizApi'
import { sudokuApi } from './sudokuApi'

describe('cliente da API', () => {
  beforeEach(() => {
    global.fetch = jest.fn()
  })

  test('abre sessão genérica com método POST e sem pontuação no corpo', async () => {
    fetch.mockResolvedValue({ ok: true, status: 201, json: async () => ({ id: 's1' }) })

    await sessionsApi.open({ gameSlug: 'velha', difficulty: 'EASY' })

    expect(fetch).toHaveBeenCalledWith(
      routes.playSessions,
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ gameSlug: 'velha', difficulty: 'EASY' }),
      }),
    )
    expect(fetch.mock.calls[0][1].body).not.toContain('score')
  })

  test('interpreta Problem Details de erro de validação', async () => {
    fetch.mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({
        title: 'Validação',
        status: 422,
        code: 'VALIDATION_FAILED',
        errors: [{ field: 'row', message: 'fora do tabuleiro' }],
      }),
    })

    const error = await request(routes.tictactoeMove('1'), { method: 'POST', body: {} }).catch((cause) => cause)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.code).toBe('VALIDATION_FAILED')
    expect(error.errors[0]).toEqual({ field: 'row', message: 'fora do tabuleiro' })
  })

  test('as rotas de sessão e catálogo estão devidamente formatadas', async () => {
    fetch.mockResolvedValue({ ok: true, status: 200, json: async () => [{ slug: 'velha' }] })
    const games = await listGames()
    expect(games).toEqual([{ slug: 'velha' }])
    expect(fetch.mock.calls[0][0]).toBe('/api/v1/games')

    expect(routes.finishSession('42')).toBe('/api/v1/play-sessions/42/finish')
    expect(routes.abandonSession('42')).toBe('/api/v1/play-sessions/42/abandon')
    expect(routes.playSession('42')).toBe('/api/v1/play-sessions/42')
    expect(routes.myPlaySessions).toBe('/api/v1/me/play-sessions')
  })

  test('as rotas da velha, quiz e sudoku batem com a MST API', () => {
    expect(routes.tictactoeMatches).toBe('/api/v1/tic-tac-toe/matches')
    expect(routes.tictactoeMove('42')).toBe('/api/v1/tic-tac-toe/matches/42/moves')
    expect(routes.quizAttempts).toBe('/api/v1/quiz/attempts')
    expect(routes.quizNextQuestion('42')).toBe('/api/v1/quiz/attempts/42/questions/next')
    expect(routes.quizAnswer('42')).toBe('/api/v1/quiz/attempts/42/answers')
    expect(routes.quizFinish('42')).toBe('/api/v1/quiz/attempts/42/finish')
    expect(routes.sudokuAttempts).toBe('/api/v1/sudoku/attempts')
    expect(routes.sudokuEntry('42')).toBe('/api/v1/sudoku/attempts/42/entries')
    expect(routes.sudokuReveal('42')).toBe('/api/v1/sudoku/attempts/42/reveal')
  })

  test('as rotas da memória, forca e 2048 batem com a MST API', () => {
    expect(routes.memoryThemes).toBe('/api/v1/memory/themes')
    expect(routes.memoryRounds).toBe('/api/v1/memory/rounds')
    expect(routes.memoryMove('7')).toBe('/api/v1/memory/rounds/7/moves')
    expect(routes.hangmanCategories).toBe('/api/v1/hangman/categories')
    expect(routes.hangmanRounds).toBe('/api/v1/hangman/rounds')
    expect(routes.hangmanGuess('7')).toBe('/api/v1/hangman/rounds/7/guesses')
    expect(routes.game2048Rounds).toBe('/api/v1/2048/rounds')
    expect(routes.game2048Move('7')).toBe('/api/v1/2048/rounds/7/moves')
  })

  test('o início de cada jogo expõe roundId a partir do id que a API devolve', async () => {
    fetch
      .mockResolvedValueOnce({ ok: true, status: 201, json: async () => ({ matchId: 'm1', playSessionId: 's1' }) })
      .mockResolvedValueOnce({ ok: true, status: 201, json: async () => ({ attemptId: 'q1', playSessionId: 's2' }) })
      .mockResolvedValueOnce({ ok: true, status: 201, json: async () => ({ attemptId: 'd1', playSessionId: 's3' }) })

    expect(await tictactoeApi.start({ mode: 'LOCAL_2P' })).toMatchObject({ roundId: 'm1', matchId: 'm1' })
    expect(fetch.mock.calls[0][1].body).toBe(JSON.stringify({ mode: 'LOCAL_2P' }))

    expect(await quizApi.start()).toMatchObject({ roundId: 'q1' })
    expect(fetch.mock.calls[1][1].body).toBe('{}')

    expect(await sudokuApi.start({ difficulty: 'HARD', timeLimitSeconds: 600 })).toMatchObject({ roundId: 'd1' })
    expect(fetch.mock.calls[2][1].body).toBe(JSON.stringify({ difficulty: 'HARD', timeLimitSeconds: 600 }))
  })

  test('jogadas da velha, quiz e sudoku enviam só o que a API espera', async () => {
    fetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

    await tictactoeApi.move('m1', { row: 2, col: 1 })
    await quizApi.answer('q1', { questionId: 'qq', optionId: 'oo' })
    await sudokuApi.entry('d1', { cellIdx: 4, value: 9 })
    await sudokuApi.entry('d1', { cellIdx: 4 })

    expect(fetch.mock.calls[0][1].body).toBe(JSON.stringify({ row: 2, col: 1 }))
    expect(fetch.mock.calls[1][1].body).toBe(JSON.stringify({ questionId: 'qq', optionId: 'oo' }))
    expect(fetch.mock.calls[2][1].body).toBe(JSON.stringify({ cellIdx: 4, value: 9 }))
    expect(fetch.mock.calls[3][1].body).toBe(JSON.stringify({ cellIdx: 4 }))
  })

  test('encerrar o quiz e revelar o sudoku marcam finished para o hook de partida', async () => {
    fetch
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ correctCount: 2, total: 2, performance: 100, message: 'Excelente :)', score: { value: 100 } }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ solution: '1'.repeat(81) }) })

    expect(await quizApi.finish('q1')).toMatchObject({ finished: true, score: { value: 100 } })
    expect(fetch.mock.calls[0][0]).toBe('/api/v1/quiz/attempts/q1/finish')
    expect(await sudokuApi.reveal('d1')).toMatchObject({ finished: true, solution: '1'.repeat(81) })
    expect(fetch.mock.calls[1][0]).toBe('/api/v1/sudoku/attempts/d1/reveal')
  })

  test('jogada do 2048 envia só a direção', async () => {
    fetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ moved: true }) })
    await game2048Api.move('r1', { direction: 'UP' })
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/2048/rounds/r1/moves',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ direction: 'UP' }) }),
    )
  })

  test('traduz falha de rede', async () => {
    fetch.mockRejectedValue(new Error('offline'))
    const error = await sessionsApi.finish('1').catch((cause) => cause)
    expect(error.code).toBe('NETWORK_ERROR')
  })
})
