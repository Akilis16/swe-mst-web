/**
 * Regras do Quiz.
 *
 * Modo local: as perguntas vêm de questions.js com o gabarito e a correção é feita aqui.
 * Modo remoto (logado): as perguntas chegam uma a uma da MST API sem gabarito
 * (NextQuestionResponse); a correção (AnswerResponse) e a nota (QuizResultResponse)
 * vêm do servidor. Nos dois modos o estado tem o mesmo formato para a tela.
 */
export function performancePercent(correct, total) {
  if (!total) return 0
  return Math.floor((correct * 100) / total)
}

export function performanceMessage(percent) {
  if (percent >= 90) return 'Excelente :)'
  if (percent >= 70) return 'Muito bom :)'
  if (percent >= 50) return 'Bom'
  return 'Pode melhorar :('
}

export function isCorrectAnswer(question, answerIndex) {
  return Boolean(question?.answers?.[answerIndex]?.correct)
}

export function createQuizState(questions) {
  return {
    questions,
    index: 0,
    correct: 0,
    selected: null,
    phase: 'ready',
  }
}

export function startQuiz(state) {
  return {
    ...state,
    phase: 'question',
    index: 0,
    correct: 0,
    selected: null,
  }
}

export function selectAnswer(state, answerIndex) {
  if (state.phase !== 'question' || state.selected !== null) return state
  const question = state.questions[state.index]
  if (!question || answerIndex < 0 || answerIndex >= question.answers.length) return state
  const right = isCorrectAnswer(question, answerIndex)
  return {
    ...state,
    selected: answerIndex,
    correct: state.correct + (right ? 1 : 0),
  }
}

export function advanceQuiz(state) {
  if (state.phase !== 'question' || state.selected === null) return state
  const index = state.index + 1
  if (index >= state.questions.length) {
    const percent = performancePercent(state.correct, state.questions.length)
    return {
      ...state,
      phase: 'finished',
      index,
      percent,
      message: performanceMessage(percent),
    }
  }
  return { ...state, index, selected: null }
}

/** Tentativa aberta na API (QuizAttemptResponse): as perguntas ainda vão chegar. */
export function createRemoteQuizState({ totalQuestions }) {
  return {
    questions: [],
    total: totalQuestions,
    index: 0,
    correct: 0,
    selected: null,
    phase: 'loading',
    remote: true,
  }
}

/** Encaixa a NextQuestionResponse na posição que o servidor informa. */
export function receiveQuestion(state, next) {
  const questions = state.questions.slice()
  questions[next.index] = {
    id: next.questionId,
    question: next.text,
    answers: (next.options ?? []).map((option) => ({ id: option.id, text: option.text, correct: false })),
  }
  return { ...state, questions, total: next.total ?? state.total, index: next.index, selected: null, phase: 'question' }
}

/** Marca a alternativa escolhida e o gabarito que veio na AnswerResponse. */
export function applyServerAnswer(state, answerIndex, { correctOptionId, correctCount }) {
  if (state.phase !== 'question' || state.selected !== null) return state
  const questions = state.questions.slice()
  const question = questions[state.index]
  if (!question) return state
  questions[state.index] = {
    ...question,
    answers: question.answers.map((answer) => ({ ...answer, correct: answer.id === correctOptionId })),
  }
  return { ...state, questions, selected: answerIndex, correct: correctCount ?? state.correct }
}

export function hasMoreQuestions(state) {
  return state.index + 1 < (state.total ?? state.questions.length)
}

/** Fecha a tentativa com a QuizResultResponse. */
export function finishRemoteQuiz(state, { correctCount, total, performance, message }) {
  const percent = performance ?? performancePercent(correctCount, total)
  return {
    ...state,
    phase: 'finished',
    correct: correctCount ?? state.correct,
    total: total ?? state.total,
    percent,
    message: message || performanceMessage(percent),
  }
}
