import { useEffect, useRef, useState } from 'react'
import { quizApi } from '../../api/quizApi'
import {
  advanceQuiz,
  applyServerAnswer,
  createQuizState,
  createRemoteQuizState,
  finishRemoteQuiz,
  hasMoreQuestions,
  performanceMessage,
  performancePercent,
  receiveQuestion,
  selectAnswer,
  startQuiz,
} from '../../games/quiz/engine'
import { questions as defaultQuestions } from '../../games/quiz/questions'
import { useGameRound } from '../../hooks/useGameRound'

const CONNECTION_LOST = 'A conexão com o servidor caiu. O quiz recomeçou sem salvar.'

export function QuizGame({ questions = defaultQuestions }) {
  const session = useGameRound()
  const [state, setState] = useState(() => createQuizState(questions))
  const [notice, setNotice] = useState('')
  const busy = useRef(false)

  useEffect(() => {
    setState(createQuizState(questions))
  }, [questions])

  async function begin({ localOnly = false, message = '' } = {}) {
    busy.current = true
    setNotice(message)
    const outcome = await session.start(localOnly ? async () => null : () => quizApi.start())
    if (outcome.status === 'stale') return
    if (outcome.status === 'online') {
      setState(createRemoteQuizState(outcome.round))
      await loadNext()
    } else {
      setState(startQuiz(createQuizState(questions)))
    }
    busy.current = false
  }

  async function loadNext() {
    const outcome = await session.play((id) => quizApi.next(id))
    if (outcome.status === 'online') {
      setState((current) => receiveQuestion(current, outcome.result))
    } else if (outcome.status === 'lost') {
      begin({ localOnly: true, message: CONNECTION_LOST })
    }
  }

  async function choose(answerIndex) {
    if (busy.current || state.selected !== null) return
    if (!state.remote) {
      setState(selectAnswer(state, answerIndex))
      return
    }
    const question = state.questions[state.index]
    const option = question?.answers[answerIndex]
    if (!option) return
    busy.current = true
    const outcome = await session.play((id) =>
      quizApi.answer(id, { questionId: question.id, optionId: option.id }),
    )
    busy.current = false
    if (outcome.status === 'online') {
      setState((current) => applyServerAnswer(current, answerIndex, outcome.result))
    } else if (outcome.status === 'lost') {
      begin({ localOnly: true, message: CONNECTION_LOST })
    }
  }

  async function next() {
    if (busy.current) return
    if (!state.remote) {
      setState(advanceQuiz(state))
      return
    }
    busy.current = true
    if (hasMoreQuestions(state)) {
      await loadNext()
    } else {
      const outcome = await session.play((id) => quizApi.finish(id))
      if (outcome.status === 'online') {
        setState((current) => finishRemoteQuiz(current, outcome.result))
      } else if (outcome.status === 'lost') {
        begin({ localOnly: true, message: CONNECTION_LOST })
      }
    }
    busy.current = false
  }

  if (state.phase === 'ready') {
    return (
      <div className="container">
        <div className="controls-container">
          <button className="start-quiz button" type="button" onClick={() => begin()}>
            Começar Quiz!
          </button>
        </div>
      </div>
    )
  }

  if (state.phase === 'finished') {
    const total = state.total ?? state.questions.length
    const percent = state.percent ?? performancePercent(state.correct, total)
    const message = state.message ?? performanceMessage(percent)
    return (
      <div className="container">
        <div className="questions-container">
          <p className="final-message">
            Você acertou {state.correct} de {total} questões!
            <span>Resultado: {message}</span>
          </p>
          {session.serverScore !== null ? <p className="status-line">Pontuação: {session.serverScore}</p> : null}
          <button className="button" type="button" onClick={() => begin()}>
            Refazer teste
          </button>
        </div>
      </div>
    )
  }

  const question = state.questions[state.index]

  return (
    <div className="container">
      <div className="questions-container">
        {question ? (
          <>
            <span className="question">{question.question}</span>
            <div className="answers-container">
              {question.answers.map((answer, answerIndex) => {
                const revealed = state.selected !== null
                let className = 'answer button'
                if (revealed) {
                  className += answer.correct ? ' correct' : ' incorrect'
                }
                return (
                  <button
                    key={answer.id ?? answer.text}
                    type="button"
                    className={className}
                    disabled={revealed}
                    onClick={() => choose(answerIndex)}
                  >
                    {answer.text}
                  </button>
                )
              })}
            </div>
          </>
        ) : (
          <span className="question" role="status">
            Carregando pergunta...
          </span>
        )}
      </div>
      {notice ? (
        <p className="banner loss" role="status">
          {notice}
        </p>
      ) : null}
      <div className="controls-container">
        {state.selected !== null ? (
          <button className="next-question button" type="button" onClick={next}>
            Próxima pergunta
          </button>
        ) : null}
      </div>
    </div>
  )
}
