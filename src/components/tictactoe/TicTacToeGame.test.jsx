import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ApiError } from '../../api/http'
import { tictactoeApi } from '../../api/tictactoeApi'
import { sessionsApi } from '../../api/sessionsApi'
import { renderLoggedIn } from '../../test/renderLoggedIn'
import { TicTacToeGame } from './TicTacToeGame'

jest.mock('../../api/tictactoeApi', () => ({
  tictactoeApi: { start: jest.fn(), move: jest.fn() },
}))

jest.mock('../../api/sessionsApi', () => ({
  sessionsApi: { abandon: jest.fn(() => Promise.resolve(null)) },
}))

const EMPTY = [
  [null, null, null],
  [null, null, null],
  [null, null, null],
]

function match(overrides = {}) {
  return {
    roundId: 'm1',
    matchId: 'm1',
    playSessionId: 's1',
    mode: 'VS_COMPUTER',
    board: EMPTY,
    nextMark: 'X',
    result: null,
    finished: false,
    moves: [],
    score: null,
    ...overrides,
  }
}

describe('TicTacToeGame', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    localStorage.clear()
  })

  test('sem login, dois jogadores: X vence na primeira linha e a API não é chamada', async () => {
    const user = userEvent.setup()
    render(<TicTacToeGame mode="local" />)

    const cells = () => screen.getAllByRole('gridcell')
    await user.click(cells()[0])
    await user.click(cells()[3])
    await user.click(cells()[1])
    await user.click(cells()[4])
    await user.click(cells()[2])

    expect(screen.getByText("O JOGADOR 'X' GANHOU!")).toBeInTheDocument()
    expect(cells()[2]).toBeDisabled()
    expect(tictactoeApi.start).not.toHaveBeenCalled()
  })

  test('sem login, contra o computador, a casa vazia seguinte recebe O', async () => {
    const user = userEvent.setup()
    render(<TicTacToeGame mode="cpu" cpuDelayMs={0} random={() => 0} />)

    await user.click(screen.getByRole('gridcell', { name: 'Casa 1' }))

    await waitFor(() => {
      expect(screen.getByRole('gridcell', { name: 'Casa 2, O' })).toBeInTheDocument()
    })
    expect(tictactoeApi.start).not.toHaveBeenCalled()
  })

  test('logado, a jogada vai como linha e coluna e o servidor responde com o O', async () => {
    tictactoeApi.start.mockResolvedValue(match())
    tictactoeApi.move
      .mockResolvedValueOnce(
        match({ board: [['X', null, null], [null, 'O', null], [null, null, null]], nextMark: 'X' }),
      )
      .mockResolvedValueOnce(
        match({
          board: [['X', 'X', 'X'], [null, 'O', 'O'], [null, null, null]],
          nextMark: null,
          result: 'X_WINS',
          finished: true,
          score: { value: 100 },
        }),
      )

    const user = userEvent.setup()
    renderLoggedIn(<TicTacToeGame mode="cpu" cpuDelayMs={0} />)

    await waitFor(() => expect(tictactoeApi.start).toHaveBeenCalledWith({ mode: 'VS_COMPUTER' }))
    await user.click(screen.getByRole('gridcell', { name: 'Casa 1' }))

    expect(await screen.findByRole('gridcell', { name: 'Casa 5, O' })).toBeInTheDocument()
    expect(tictactoeApi.move).toHaveBeenNthCalledWith(1, 'm1', { row: 0, col: 0 })

    await user.click(screen.getByRole('gridcell', { name: 'Casa 2' }))

    expect(await screen.findByText("O JOGADOR 'X' GANHOU!")).toBeInTheDocument()
    expect(screen.getByText('Pontuação: 100')).toBeInTheDocument()
    expect(tictactoeApi.move).toHaveBeenNthCalledWith(2, 'm1', { row: 0, col: 1 })
  })

  test('logado, jogada recusada pelo servidor é ignorada', async () => {
    tictactoeApi.start.mockResolvedValue(match({ mode: 'LOCAL_2P' }))
    tictactoeApi.move.mockRejectedValue(new ApiError({ status: 409, code: 'TICTACTOE_CELL_OCCUPIED' }))

    const user = userEvent.setup()
    renderLoggedIn(<TicTacToeGame mode="local" />)
    await waitFor(() => expect(tictactoeApi.start).toHaveBeenCalled())

    await user.click(screen.getByRole('gridcell', { name: 'Casa 1' }))

    await waitFor(() => expect(tictactoeApi.move).toHaveBeenCalledTimes(1))
    expect(screen.getByRole('gridcell', { name: 'Casa 1' })).toBeInTheDocument()
    expect(screen.getByText('JOGADOR DA VEZ: X')).toBeInTheDocument()
  })

  test('se a API cair no meio, avisa e segue em modo local', async () => {
    tictactoeApi.start.mockResolvedValue(match({ mode: 'LOCAL_2P' }))
    tictactoeApi.move.mockRejectedValue(new ApiError({ status: 0, code: 'NETWORK_ERROR' }))

    const user = userEvent.setup()
    renderLoggedIn(<TicTacToeGame mode="local" />)
    await waitFor(() => expect(tictactoeApi.start).toHaveBeenCalled())

    await user.click(screen.getByRole('gridcell', { name: 'Casa 1' }))

    expect(await screen.findByText(/A conexão com o servidor caiu/)).toBeInTheDocument()
    await user.click(screen.getByRole('gridcell', { name: 'Casa 1' }))
    expect(screen.getByRole('gridcell', { name: 'Casa 1, X' })).toBeInTheDocument()
    expect(tictactoeApi.move).toHaveBeenCalledTimes(1)
  })

  test('jogar de novo abre outra partida sem abandonar a que o servidor já encerrou', async () => {
    tictactoeApi.start
      .mockResolvedValueOnce(match({ mode: 'LOCAL_2P', playSessionId: 's1' }))
      .mockResolvedValueOnce(match({ mode: 'LOCAL_2P', playSessionId: 's2', roundId: 'm2', matchId: 'm2' }))
    tictactoeApi.move.mockResolvedValue(
      match({ board: [['X', 'X', 'X'], ['O', 'O', null], [null, null, null]], result: 'X_WINS', finished: true }),
    )

    const user = userEvent.setup()
    renderLoggedIn(<TicTacToeGame mode="local" />)
    await waitFor(() => expect(tictactoeApi.start).toHaveBeenCalledTimes(1))

    await user.click(screen.getByRole('gridcell', { name: 'Casa 1' }))
    await user.click(await screen.findByRole('button', { name: 'Jogar de novo' }))

    await waitFor(() => expect(tictactoeApi.start).toHaveBeenCalledTimes(2))
    // a partida encerrada pelo servidor não é abandonada de novo
    expect(sessionsApi.abandon).not.toHaveBeenCalled()
  })
})
