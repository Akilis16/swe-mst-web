import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ApiError } from '../../api/http'
import { quizApi } from '../../api/quizApi'
import { renderLoggedIn } from '../../test/renderLoggedIn'
import { QuizGame } from './QuizGame'

jest.mock('../../api/quizApi', () => ({
  quizApi: { start: jest.fn(), next: jest.fn(), answer: jest.fn(), finish: jest.fn() },
}))

jest.mock('../../api/sessionsApi', () => ({
  sessionsApi: { abandon: jest.fn(() => Promise.resolve(null)) },
}))

const questions = [
  {
    question: 'Primeira?',
    answers: [
      { text: 'Certa', correct: true },
      { text: 'Errada', correct: false },
    ],
  },
  {
    question: 'Segunda?',
    answers: [
      { text: 'Errada', correct: false },
      { text: 'Certa', correct: true },
    ],
  },
]

const attempt = { roundId: 'a1', attemptId: 'a1', playSessionId: 's1', totalQuestions: 2, answered: 0, correctCount: 0, finished: false }

function serverQuestion(index, text, options) {
  return { questionId: `q${index}`, index, total: 2, category: 'Teste', text, options }
}

describe('QuizGame', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    localStorage.clear()
  })

  test('sem login corrige no navegador e mostra o resultado final', async () => {
    const user = userEvent.setup()
    render(<QuizGame questions={questions} />)

    await user.click(screen.getByRole('button', { name: 'Começar Quiz!' }))
    await user.click(screen.getByRole('button', { name: 'Certa' }))
    expect(screen.getByRole('button', { name: 'Certa' })).toHaveClass('correct')
    expect(screen.getByRole('button', { name: 'Errada' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Próxima pergunta' }))
    await user.click(screen.getByRole('button', { name: 'Errada' }))
    await user.click(screen.getByRole('button', { name: 'Próxima pergunta' }))

    expect(screen.getByText(/Você acertou 1 de 2 questões!/)).toBeInTheDocument()
    expect(screen.getByText(/Resultado: Bom/)).toBeInTheDocument()
    expect(quizApi.start).not.toHaveBeenCalled()
  })

  test('logado, as perguntas vêm sem gabarito e o servidor corrige e pontua', async () => {
    quizApi.start.mockResolvedValue(attempt)
    quizApi.next
      .mockResolvedValueOnce(serverQuestion(0, 'Primeira?', [{ id: 'o1', text: 'Um' }, { id: 'o2', text: 'Dois' }]))
      .mockResolvedValueOnce(serverQuestion(1, 'Segunda?', [{ id: 'o3', text: 'Três' }, { id: 'o4', text: 'Quatro' }]))
    quizApi.answer
      .mockResolvedValueOnce({ correct: true, correctOptionId: 'o1', correctCount: 1, answered: 1, total: 2 })
      .mockResolvedValueOnce({ correct: false, correctOptionId: 'o4', correctCount: 1, answered: 2, total: 2 })
    quizApi.finish.mockResolvedValue({
      correctCount: 1,
      total: 2,
      performance: 50,
      message: 'Bom',
      finished: true,
      score: { value: 50 },
    })

    const user = userEvent.setup()
    renderLoggedIn(<QuizGame questions={questions} />)

    await user.click(screen.getByRole('button', { name: 'Começar Quiz!' }))
    expect(await screen.findByText('Primeira?')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Certa' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Um' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Um' })).toHaveClass('correct'))
    expect(quizApi.answer).toHaveBeenNthCalledWith(1, 'a1', { questionId: 'q0', optionId: 'o1' })

    await user.click(screen.getByRole('button', { name: 'Próxima pergunta' }))
    expect(await screen.findByText('Segunda?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Três' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Três' })).toHaveClass('incorrect'))
    expect(screen.getByRole('button', { name: 'Quatro' })).toHaveClass('correct')

    await user.click(screen.getByRole('button', { name: 'Próxima pergunta' }))

    expect(await screen.findByText(/Você acertou 1 de 2 questões!/)).toBeInTheDocument()
    expect(screen.getByText(/Resultado: Bom/)).toBeInTheDocument()
    expect(screen.getByText('Pontuação: 50')).toBeInTheDocument()
    expect(quizApi.finish).toHaveBeenCalledWith('a1')
  })

  test('se a API cair no meio, avisa e recomeça com as perguntas locais', async () => {
    quizApi.start.mockResolvedValue(attempt)
    quizApi.next.mockResolvedValueOnce(serverQuestion(0, 'Primeira?', [{ id: 'o1', text: 'Um' }, { id: 'o2', text: 'Dois' }]))
    quizApi.answer.mockRejectedValue(new ApiError({ status: 0, code: 'NETWORK_ERROR' }))

    const user = userEvent.setup()
    renderLoggedIn(<QuizGame questions={questions} />)

    await user.click(screen.getByRole('button', { name: 'Começar Quiz!' }))
    await user.click(await screen.findByRole('button', { name: 'Um' }))

    expect(await screen.findByText(/A conexão com o servidor caiu/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Certa' })).toBeInTheDocument()
    expect(quizApi.answer).toHaveBeenCalledTimes(1)
  })
})
