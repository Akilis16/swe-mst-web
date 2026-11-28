import { useEffect, useRef, useState } from 'react'
import { sudokuApi } from '../../api/sudokuApi'
import {
  INITIAL_LIVES,
  LEVELS,
  NOTICES,
  applyServerEntry,
  classifyInput,
  createRemoteSudokuState,
  createSudokuState,
  formatClock,
  inputDigit,
  pickPuzzle,
  revealSolution,
  tick,
} from '../../games/sudoku/engine'
import { puzzles } from '../../games/sudoku/puzzles'
import { useGameRound } from '../../hooks/useGameRound'
import { SudokuGrid } from './SudokuGrid'

const CONNECTION_LOST = 'A conexão com o servidor caiu. Uma nova partida começou sem salvar.'

export function SudokuGame({ random = Math.random }) {
  const session = useGameRound()
  const [level, setLevel] = useState('easy')
  const [minutes, setMinutes] = useState(5)
  const [started, setStarted] = useState(false)
  const [state, setState] = useState(null)
  const [notice, setNotice] = useState('')
  const busy = useRef(false)

  useEffect(() => {
    if (!started || !state || state.status !== 'playing') return undefined
    const timer = setInterval(() => {
      setState((current) => (current ? tick(current) : current))
    }, 1000)
    return () => clearInterval(timer)
  }, [started, state?.status])

  // O relógio é contado no cliente; no servidor a tentativa expira sozinha.
  // Quando o tempo acaba aqui, a sessão aberta é abandonada.
  useEffect(() => {
    if (state?.remote && state.status === 'lost' && state.notice === NOTICES.timeout) session.abandon()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.status])

  async function begin(nextLevel = level, nextMinutes = minutes, { localOnly = false, message = '' } = {}) {
    busy.current = true
    setNotice(message)
    const rank = LEVELS.find((item) => item.id === nextLevel)
    const outcome = await session.start(
      localOnly
        ? async () => null
        : () => sudokuApi.start({ difficulty: rank.code, timeLimitSeconds: nextMinutes * 60 }),
    )
    if (outcome.status === 'stale') return
    if (outcome.status === 'online') {
      setState(createRemoteSudokuState(outcome.round))
    } else {
      const { puzzle } = pickPuzzle(puzzles[nextLevel], random)
      setState(
        createSudokuState({
          mask: puzzle.mask,
          solution: puzzle.solution,
          lives: INITIAL_LIVES,
          seconds: nextMinutes * 60,
        }),
      )
    }
    setStarted(true)
    busy.current = false
  }

  async function onInput(index, raw) {
    if (!state || state.status !== 'playing' || busy.current) return
    const digit = raw.slice(-1)
    if (!state.remote) {
      setState(inputDigit(state, index, digit))
      return
    }
    const kind = classifyInput(state, index, digit)
    if (kind === 'given' || kind === 'ignore') return
    busy.current = true
    const outcome = await session.play((id) =>
      sudokuApi.entry(id, { cellIdx: index, value: kind === 'digit' ? Number(digit) : undefined }),
    )
    busy.current = false
    if (outcome.status === 'online') {
      setState((current) => applyServerEntry(current, index, digit, outcome.result))
    } else if (outcome.status === 'lost') {
      begin(level, minutes, { localOnly: true, message: CONNECTION_LOST })
    }
  }

  async function reveal() {
    if (!state || state.status !== 'playing' || busy.current) return
    if (!state.remote) {
      setState((current) => (current ? revealSolution(current) : current))
      return
    }
    busy.current = true
    const outcome = await session.play((id) => sudokuApi.reveal(id))
    busy.current = false
    if (outcome.status === 'online') {
      setState((current) => revealSolution(current, outcome.result.solution))
    } else if (outcome.status === 'lost') {
      begin(level, minutes, { localOnly: true, message: CONNECTION_LOST })
    }
  }

  const locked = started && state?.status === 'playing'
  const statusNotice = state?.notice && state.notice !== 'SUDOKU_CELL_IS_GIVEN' ? state.notice : ''
  const clock = formatClock(state && state.secondsLeft !== null ? state.secondsLeft : minutes * 60)
  const [clockMin, clockSec] = clock.split(':')

  return (
    <section className="sudoku-container">
      <h1 className="sudoku-title">SUDOKU</h1>

      <button
        type="button"
        id="start"
        onClick={() => begin()}
        disabled={locked}
      >
        Jogar
      </button>
      <button
        type="button"
        id="replay"
        onClick={() => begin()}
        disabled={!started}
      >
        Novo jogo
      </button>
      <button
        type="button"
        id="answer"
        onClick={reveal}
        disabled={!started || state?.status !== 'playing'}
      >
        Resposta
      </button>

      <div id="timer">
        Tempo Restante: <span id="time_min">{clockMin}</span>:<span id="time_sec">{clockSec}</span>
      </div>

      <div id="lives">Chances restantes: {state ? state.lives : INITIAL_LIVES}</div>

      <div id="game_type">
        <h3>ESCOLHA O NIVEL:</h3>
        <label>
          <input
            type="radio"
            id="easy"
            className="label"
            name="diff_level"
            checked={level === 'easy'}
            disabled={locked}
            onChange={() => setLevel('easy')}
          />{' '}
          fácil
        </label>
        <label>
          <input
            type="radio"
            id="medium"
            className="label"
            name="diff_level"
            checked={level === 'medium'}
            disabled={locked}
            onChange={() => setLevel('medium')}
          />{' '}
          Médio
        </label>
        <label>
          <input
            type="radio"
            id="hard"
            className="label"
            name="diff_level"
            checked={level === 'hard'}
            disabled={locked}
            onChange={() => setLevel('hard')}
          />{' '}
          Dificil
        </label>

        <h3>TEMPO LIMITE :</h3>
        <label>
          <input
            type="radio"
            id="time1"
            className="label"
            name="time"
            checked={minutes === 3}
            disabled={locked}
            onChange={() => setMinutes(3)}
          />{' '}
          <span id="time1_min">03</span>:<span id="time1_sec">00</span>
        </label>
        <label>
          <input
            type="radio"
            id="time2"
            className="label"
            name="time"
            checked={minutes === 5}
            disabled={locked}
            onChange={() => setMinutes(5)}
          />{' '}
          <span id="time2_min">05</span>:<span id="time2_sec">00</span>
        </label>
        <label>
          <input
            type="radio"
            id="time3"
            className="label"
            name="time"
            checked={minutes === 10}
            disabled={locked}
            onChange={() => setMinutes(10)}
          />{' '}
          <span id="time3_min">10</span>:<span id="time3_sec">00</span>
        </label>
      </div>

      <SudokuGrid
        cells={state?.cells}
        disabled={!state || state.status !== 'playing'}
        onInput={onInput}
      />

      {statusNotice ? (
        <p className={`banner ${state.status === 'solved' ? 'win' : ''} ${state.status === 'lost' ? 'loss' : ''}`} role="status">
          {statusNotice}
        </p>
      ) : null}

      {session.serverScore !== null ? <p className="status-line">Pontuação: {session.serverScore}</p> : null}

      {notice ? (
        <p className="banner loss" role="status">
          {notice}
        </p>
      ) : null}
    </section>
  )
}
