import { useEffect, useRef, useState } from 'react'
import { tictactoeApi } from '../../api/tictactoeApi'
import {
  API_MODES,
  applyMove,
  chooseCpuIndex,
  createBoard,
  createMatchState,
  findWinner,
  isDraw,
  opponent,
  toRowCol,
} from '../../games/tictactoe/engine'
import { useGameRound } from '../../hooks/useGameRound'
import { Board } from './Board'

const CONNECTION_LOST = 'A conexão com o servidor caiu. Uma nova partida começou sem salvar.'

export function TicTacToeGame({ mode, cpuDelayMs = 300, random = Math.random }) {
  const session = useGameRound()
  const [board, setBoard] = useState(createBoard)
  const [player, setPlayer] = useState('X')
  const [result, setResult] = useState(null)
  const [notice, setNotice] = useState('')
  // true quando a partida roda só no navegador (visitante ou API indisponível).
  const local = useRef(true)
  const busy = useRef(false)

  useEffect(() => {
    begin()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])

  // Jogada do computador no modo local; online, o servidor responde o O na mesma chamada.
  useEffect(() => {
    if (!local.current || mode !== 'cpu' || player !== 'O' || result) return undefined
    const timer = setTimeout(() => {
      const index = chooseCpuIndex(board, random)
      if (index >= 0) commitLocal(index, 'O')
    }, cpuDelayMs)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, player, result, mode, cpuDelayMs])

  function apply({ board: nextBoard, player: nextPlayer, result: nextResult }) {
    setBoard(nextBoard)
    setPlayer(nextPlayer)
    setResult(nextResult)
  }

  async function begin({ localOnly = false, message = '' } = {}) {
    busy.current = false
    setNotice(message)
    const outcome = await session.start(
      localOnly ? async () => null : () => tictactoeApi.start({ mode: API_MODES[mode] }),
    )
    if (outcome.status === 'stale') return
    if (outcome.status === 'online') {
      local.current = false
      apply(createMatchState(outcome.round))
    } else {
      local.current = true
      apply({ board: createBoard(), player: 'X', result: null })
    }
  }

  function commitLocal(index, symbol) {
    const move = applyMove(board, index, symbol)
    if (!move.ok) return
    const next = move.board
    const winner = findWinner(next)
    if (winner) {
      apply({ board: next, player: symbol, result: { type: 'win', winner } })
    } else if (isDraw(next)) {
      apply({ board: next, player: symbol, result: { type: 'draw', winner: null } })
    } else {
      apply({ board: next, player: opponent(symbol), result: null })
    }
  }

  async function commitRemote(index) {
    busy.current = true
    const outcome = await session.play((id) => tictactoeApi.move(id, toRowCol(index)))
    busy.current = false
    if (outcome.status === 'online') {
      apply(createMatchState(outcome.result))
    } else if (outcome.status === 'lost') {
      begin({ localOnly: true, message: CONNECTION_LOST })
    }
  }

  function onPlay(index) {
    if (result || busy.current) return
    if (mode === 'cpu' && player !== 'X') return
    if (local.current) commitLocal(index, player)
    else commitRemote(index)
  }

  const message = resultMessage(result, mode)

  return (
    <main className="velha-main">
      <h1>Jogo da Velha</h1>
      <hr />
      <Board board={board} disabled={Boolean(result)} onPlay={onPlay} />
      <h2 className="currentPlayer" aria-live="polite">
        {message || `JOGADOR DA VEZ: ${player}`}
      </h2>
      {session.serverScore !== null ? <p className="status-line">Pontuação: {session.serverScore}</p> : null}
      {notice ? (
        <p className="banner loss" role="status">
          {notice}
        </p>
      ) : null}
      {result ? (
        <div className="velha-actions">
          <button className="btn-jogar" type="button" onClick={() => begin()}>
            <h1>Jogar de novo</h1>
          </button>
        </div>
      ) : null}
    </main>
  )
}

function resultMessage(result, mode) {
  if (!result) return ''
  if (result.type === 'draw') return 'DEU EMPATE!'
  if (mode === 'cpu' && result.winner === 'O') return 'O COMPUTADOR GANHOU!'
  return `O JOGADOR '${result.winner}' GANHOU!`
}
