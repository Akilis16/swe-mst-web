/**
 * Regras do Sudoku.
 *
 * Modo local: puzzle e solução vêm de puzzles.js e a conferência é feita aqui.
 * Modo remoto (logado): a MST API sorteia o puzzle (SudokuAttemptResponse, só as
 * casas dadas), confere cada casa (EntryResponse) e só entrega a solução em
 * `reveal`. Nos dois modos o estado tem o mesmo formato para a tela.
 */
export const INITIAL_LIVES = 5
export const TIME_OPTIONS_MINUTES = [3, 5, 10]
export const LEVELS = [
  { id: 'easy', label: 'Fácil', rank: 1, code: 'EASY' },
  { id: 'medium', label: 'Médio', rank: 2, code: 'MEDIUM' },
  { id: 'hard', label: 'Difícil', rank: 3, code: 'HARD' },
]

export const NOTICES = {
  wrong: 'Número errado, perdeu uma chance!',
  lost: 'você perdeu!',
  solved: 'parabéns, você ganhou!',
  timeout: 'Tempo esgotado!',
}

export function createSudokuState({ mask, solution, lives = INITIAL_LIVES, seconds }) {
  if (mask.length !== solution.length) {
    throw new Error('Máscara e solução do Sudoku precisam ter o mesmo tamanho.')
  }
  const cells = mask.split('').map((char) => ({
    value: char === '-' ? '' : char,
    given: char !== '-',
  }))
  return {
    cells,
    solution,
    lives,
    secondsLeft: seconds,
    status: 'playing',
    notice: null,
  }
}

export function inputDigit(state, index, digit) {
  if (state.status !== 'playing') return state
  const cell = state.cells[index]
  if (!cell) return state
  if (cell.given) {
    return { ...state, notice: 'SUDOKU_CELL_IS_GIVEN' }
  }
  if (digit === '') {
    const cells = state.cells.slice()
    cells[index] = { ...cell, value: '' }
    return { ...state, cells, notice: null }
  }
  if (!/^[1-9]$/.test(digit)) return state
  if (digit !== state.solution[index]) {
    if (state.lives <= 1) {
      return { ...state, lives: 0, status: 'lost', notice: NOTICES.lost }
    }
    return {
      ...state,
      lives: state.lives - 1,
      notice: NOTICES.wrong,
    }
  }
  const cells = state.cells.slice()
  cells[index] = { ...cell, value: digit }
  const solved = cells.every((item, cellIndex) => item.value === state.solution[cellIndex])
  if (solved) {
    return { ...state, cells, status: 'solved', notice: NOTICES.solved }
  }
  return { ...state, cells, notice: null }
}

export function revealSolution(state, solution = state.solution) {
  if (!solution) return state
  return {
    ...state,
    solution,
    status: 'abandoned',
    notice: null,
    cells: state.cells.map((cell, index) => ({
      ...cell,
      value: solution[index],
    })),
  }
}

export function tick(state) {
  if (state.status !== 'playing') return state
  if (state.secondsLeft <= 1) {
    return { ...state, secondsLeft: 0, status: 'lost', notice: NOTICES.timeout }
  }
  return { ...state, secondsLeft: state.secondsLeft - 1 }
}

export function formatClock(totalSeconds) {
  const safe = Math.max(0, totalSeconds)
  const minutes = Math.floor(safe / 60)
  const seconds = safe % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function pickPuzzle(collection, random = Math.random) {
  const index = Math.floor(random() * collection.length)
  return { index, puzzle: collection[index] }
}

function statusFromResult(result) {
  if (result === 'WIN') return { status: 'solved', notice: NOTICES.solved }
  if (result === 'TIMEOUT') return { status: 'lost', notice: NOTICES.timeout }
  if (result === 'LOSS') return { status: 'lost', notice: NOTICES.lost }
  return { status: 'abandoned', notice: null }
}

/** Estado da tela a partir de SudokuAttemptResponse (sem solução). */
export function createRemoteSudokuState({
  givens,
  grid,
  mistakes = 0,
  mistakesAllowed,
  timeLimitSeconds,
  elapsedSeconds = 0,
  finished = false,
  result = null,
}) {
  const values = typeof grid === 'string' && grid.length === givens.length ? grid : givens
  const cells = givens.split('').map((char, index) => ({
    value: values[index] === '0' ? '' : values[index],
    given: char !== '0',
  }))
  return {
    cells,
    solution: null,
    remote: true,
    mistakesAllowed,
    lives: Math.max(0, mistakesAllowed - mistakes),
    secondsLeft: timeLimitSeconds ? Math.max(0, timeLimitSeconds - elapsedSeconds) : null,
    ...(finished ? statusFromResult(result) : { status: 'playing', notice: null }),
  }
}

/** O que fazer com uma digitação no modo remoto antes de chamar a API. */
export function classifyInput(state, index, digit) {
  if (state.status !== 'playing') return 'ignore'
  const cell = state.cells[index]
  if (!cell) return 'ignore'
  if (cell.given) return 'given'
  if (digit === '') return cell.value === '' ? 'ignore' : 'erase'
  return /^[1-9]$/.test(digit) ? 'digit' : 'ignore'
}

/** Aplica a EntryResponse à casa digitada. */
export function applyServerEntry(state, index, digit, entry) {
  const lives = Math.max(0, (entry.mistakesAllowed ?? state.mistakesAllowed) - (entry.mistakes ?? 0))
  const ending = entry.finished ? statusFromResult(entry.result) : null
  if (!entry.correct) {
    return { ...state, lives, status: ending?.status ?? 'playing', notice: ending?.notice ?? NOTICES.wrong }
  }
  const cells = state.cells.slice()
  cells[index] = { ...cells[index], value: digit }
  return { ...state, cells, lives, status: ending?.status ?? 'playing', notice: ending?.notice ?? null }
}
