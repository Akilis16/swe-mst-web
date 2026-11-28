import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ApiError } from '../../api/http'
import { sudokuApi } from '../../api/sudokuApi'
import { sessionsApi } from '../../api/sessionsApi'
import { renderLoggedIn } from '../../test/renderLoggedIn'
import { cellIndex } from './SudokuGrid'
import { SudokuGame } from './SudokuGame'

jest.mock('../../api/sudokuApi', () => ({
  sudokuApi: { start: jest.fn(), entry: jest.fn(), reveal: jest.fn() },
}))

jest.mock('../../api/sessionsApi', () => ({
  sessionsApi: { abandon: jest.fn(() => Promise.resolve(null)) },
}))

const GIVENS = '5' + '0'.repeat(80)
const SOLUTION = '534678912672195348198342567859761423426853791713924856961537284287419635345286179'

function attempt(overrides = {}) {
  return {
    roundId: 'd1',
    attemptId: 'd1',
    playSessionId: 's1',
    difficulty: 'EASY',
    givens: GIVENS,
    grid: GIVENS,
    mistakes: 0,
    mistakesAllowed: 3,
    timeLimitSeconds: 300,
    elapsedSeconds: 0,
    remainingCells: 80,
    finished: false,
    result: null,
    score: null,
    ...overrides,
  }
}

describe('SudokuGame', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    localStorage.clear()
  })

  test('a grade agrupa as casas em blocos 3x3 reais', () => {
    expect(cellIndex(0, 0)).toBe(0)
    expect(cellIndex(0, 3)).toBe(9)
    expect(cellIndex(1, 0)).toBe(3)
    expect(cellIndex(8, 8)).toBe(80)
  })

  test('sem login confere no navegador: número errado avisa e revelar encerra', async () => {
    const user = userEvent.setup()
    render(<SudokuGame random={() => 0} />)

    await user.click(screen.getByRole('button', { name: 'Jogar' }))
    const empty = screen.getByRole('textbox', { name: 'Célula 2' })
    await user.type(empty, '9')

    expect(await screen.findByText('Número errado, perdeu uma chance!')).toBeInTheDocument()
    expect(screen.getByText(/Chances restantes: 4/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Resposta' }))
    expect(screen.getByRole('textbox', { name: 'Célula 2' })).toHaveValue('1')
    expect(screen.getByRole('button', { name: 'Resposta' })).toBeDisabled()
    expect(sudokuApi.start).not.toHaveBeenCalled()
  })

  test('logado, o servidor sorteia o puzzle, confere cada casa e pontua', async () => {
    sudokuApi.start.mockResolvedValue(attempt())
    sudokuApi.entry
      .mockResolvedValueOnce({ correct: false, mistakes: 1, mistakesAllowed: 3, remainingCells: 80, finished: false, result: null })
      .mockResolvedValueOnce({ correct: true, mistakes: 1, mistakesAllowed: 3, remainingCells: 0, finished: true, result: 'WIN', score: { value: 80 } })

    const user = userEvent.setup()
    renderLoggedIn(<SudokuGame />)

    await user.click(screen.getByRole('button', { name: 'Jogar' }))
    await waitFor(() =>
      expect(sudokuApi.start).toHaveBeenCalledWith({ difficulty: 'EASY', timeLimitSeconds: 300 }),
    )
    expect(screen.getByRole('textbox', { name: 'Célula 1' })).toHaveValue('5')
    expect(screen.getByText(/Chances restantes: 3/)).toBeInTheDocument()

    await user.type(screen.getByRole('textbox', { name: 'Célula 2' }), '9')
    expect(await screen.findByText('Número errado, perdeu uma chance!')).toBeInTheDocument()
    expect(screen.getByText(/Chances restantes: 2/)).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Célula 2' })).toHaveValue('')
    expect(sudokuApi.entry).toHaveBeenNthCalledWith(1, 'd1', { cellIdx: 1, value: 9 })

    await user.type(screen.getByRole('textbox', { name: 'Célula 2' }), '3')
    expect(await screen.findByText('parabéns, você ganhou!')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Célula 2' })).toHaveValue('3')
    expect(screen.getByText('Pontuação: 80')).toBeInTheDocument()
  })

  test('logado, revelar busca a solução no servidor e encerra sem pontuação', async () => {
    sudokuApi.start.mockResolvedValue(attempt())
    sudokuApi.reveal.mockResolvedValue({ solution: SOLUTION, finished: true })

    const user = userEvent.setup()
    renderLoggedIn(<SudokuGame />)

    await user.click(screen.getByRole('button', { name: 'Jogar' }))
    await waitFor(() => expect(sudokuApi.start).toHaveBeenCalled())
    await user.click(screen.getByRole('button', { name: 'Resposta' }))

    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Célula 81' })).toHaveValue('9'))
    expect(sudokuApi.reveal).toHaveBeenCalledWith('d1')
    expect(screen.queryByText(/Pontuação:/)).not.toBeInTheDocument()
    // a API já abandonou a sessão ao revelar; o cliente não repete
    expect(sessionsApi.abandon).not.toHaveBeenCalled()
  })

  test('se a API cair no meio, avisa e segue com um puzzle local', async () => {
    sudokuApi.start.mockResolvedValue(attempt())
    sudokuApi.entry.mockRejectedValue(new ApiError({ status: 0, code: 'NETWORK_ERROR' }))

    const user = userEvent.setup()
    renderLoggedIn(<SudokuGame random={() => 0} />)

    await user.click(screen.getByRole('button', { name: 'Jogar' }))
    await waitFor(() => expect(sudokuApi.start).toHaveBeenCalled())
    await user.type(screen.getByRole('textbox', { name: 'Célula 2' }), '9')

    expect(await screen.findByText(/A conexão com o servidor caiu/)).toBeInTheDocument()
    expect(screen.getByText(/Chances restantes: 5/)).toBeInTheDocument()
    expect(sudokuApi.entry).toHaveBeenCalledTimes(1)
  })
})
