/**
 * Regras do Jogo da Velha.
 *
 * O tabuleiro local é uma lista de 9 casas ('X', 'O' ou null), na mesma ordem
 * em que a MST API devolve `board` (3 linhas de 3). As funções de conversão
 * abaixo ligam os dois formatos e os modos de jogo aos da API.
 */
export const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
]

export const EMPTY_BOARD = [null, null, null, null, null, null, null, null, null]

export function createBoard() {
  return EMPTY_BOARD.slice()
}

export function opponent(symbol) {
  return symbol === 'X' ? 'O' : 'X'
}

export function applyMove(board, index, symbol) {
  if (!Number.isInteger(index) || index < 0 || index > 8) {
    return { ok: false, code: 'INVALID_CELL', board }
  }
  if (board[index]) {
    return { ok: false, code: 'TICTACTOE_CELL_OCCUPIED', board }
  }
  const next = board.slice()
  next[index] = symbol
  return { ok: true, board: next }
}

export function findWinner(board) {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a]
    }
  }
  return null
}

export function isDraw(board) {
  return board.every(Boolean) && !findWinner(board)
}

export function emptyIndexes(board) {
  return board.reduce((indexes, cell, index) => {
    if (!cell) indexes.push(index)
    return indexes
  }, [])
}

export function chooseCpuIndex(board, random = Math.random) {
  const empty = emptyIndexes(board)
  if (empty.length === 0) return -1
  const pick = Math.floor(random() * empty.length)
  return empty[pick]
}

export function outcomeForHuman(result, winner) {
  if (result === 'draw') return 'draw'
  if (winner === 'X') return 'win'
  return 'loss'
}

/** Modos da tela (`local`, `cpu`) para os da API. */
export const API_MODES = { local: 'LOCAL_2P', cpu: 'VS_COMPUTER' }

export function toRowCol(index) {
  return { row: Math.floor(index / 3), col: index % 3 }
}

/** `board` da API (3x3, casa vazia null ou '') para a lista de 9 casas. */
export function flattenBoard(rows) {
  if (!Array.isArray(rows)) return createBoard()
  const flat = rows.flat().map((cell) => (cell === 'X' || cell === 'O' ? cell : null))
  return flat.length === 9 ? flat : createBoard()
}

/** `result` da API (X_WINS, O_WINS, DRAW) para o resultado da tela. */
export function resultFromApi(result) {
  if (result === 'DRAW') return { type: 'draw', winner: null }
  if (result === 'X_WINS') return { type: 'win', winner: 'X' }
  if (result === 'O_WINS') return { type: 'win', winner: 'O' }
  return null
}

/** Estado da tela a partir de TicTacToeMatchResponse. */
export function createMatchState({ board, nextMark, result }) {
  return {
    board: flattenBoard(board),
    player: nextMark === 'O' ? 'O' : 'X',
    result: resultFromApi(result),
  }
}
