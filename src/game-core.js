export const DIFFICULTIES = {
  easy: { label: "Easy", width: 9, height: 9, mines: 10 },
  medium: { label: "Medium", width: 16, height: 16, mines: 40 },
  hard: { label: "Hard", width: 30, height: 16, mines: 99 },
};

export function createGame(level = "easy", rng = Math.random) {
  const config = DIFFICULTIES[level] ?? DIFFICULTIES.easy;
  const cells = Array.from({ length: config.width * config.height }, (_, index) => ({
    index,
    mine: false,
    revealed: false,
    flagged: false,
    adjacent: 0,
    exploded: false,
  }));

  return {
    level,
    width: config.width,
    height: config.height,
    mineCount: config.mines,
    cells,
    status: "ready",
    firstMove: true,
    revealedCount: 0,
    flagCount: 0,
    rng,
  };
}

export function getCell(game, index) {
  return game.cells[index] ?? null;
}

export function getNeighbors(game, index) {
  const x = index % game.width;
  const y = Math.floor(index / game.width);
  const neighbors = [];

  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= game.width || ny >= game.height) continue;
      neighbors.push(ny * game.width + nx);
    }
  }

  return neighbors;
}

export function toggleFlag(game, index) {
  if (game.status === "won" || game.status === "lost") return { changed: false };
  const cell = getCell(game, index);
  if (!cell || cell.revealed) return { changed: false };

  cell.flagged = !cell.flagged;
  game.flagCount += cell.flagged ? 1 : -1;
  return { changed: true, flagged: cell.flagged };
}

export function revealCell(game, index) {
  if (game.status === "won" || game.status === "lost") return { changed: false, revealed: [] };
  const cell = getCell(game, index);
  if (!cell || cell.flagged || cell.revealed) return { changed: false, revealed: [] };

  if (game.firstMove) {
    placeMines(game, index);
    game.firstMove = false;
    game.status = "playing";
  }

  if (cell.mine) {
    cell.revealed = true;
    cell.exploded = true;
    game.status = "lost";
    revealMines(game);
    markWrongFlags(game);
    return { changed: true, lost: true, revealed: [index] };
  }

  const revealed = floodReveal(game, index);
  if (isWin(game)) {
    game.status = "won";
    markFlagsOnWin(game);
  }

  return { changed: revealed.length > 0, won: game.status === "won", revealed };
}

function placeMines(game, firstIndex) {
  const safe = new Set([firstIndex, ...getNeighbors(game, firstIndex)]);
  let candidates = game.cells.map((cell) => cell.index).filter((index) => !safe.has(index));

  if (candidates.length < game.mineCount) {
    candidates = game.cells.map((cell) => cell.index).filter((index) => index !== firstIndex);
  }

  for (let placed = 0; placed < game.mineCount; placed += 1) {
    const pick = Math.floor(game.rng() * candidates.length);
    const [index] = candidates.splice(pick, 1);
    game.cells[index].mine = true;
  }

  for (const cell of game.cells) {
    if (cell.mine) continue;
    cell.adjacent = getNeighbors(game, cell.index).filter((neighbor) => game.cells[neighbor].mine).length;
  }
}

function floodReveal(game, startIndex) {
  const revealed = [];
  const queue = [startIndex];
  const seen = new Set();

  while (queue.length > 0) {
    const index = queue.shift();
    if (seen.has(index)) continue;
    seen.add(index);

    const cell = game.cells[index];
    if (!cell || cell.revealed || cell.flagged || cell.mine) continue;

    cell.revealed = true;
    game.revealedCount += 1;
    revealed.push(index);

    if (cell.adjacent === 0) {
      for (const neighbor of getNeighbors(game, index)) {
        const neighborCell = game.cells[neighbor];
        if (!neighborCell.revealed && !neighborCell.flagged && !neighborCell.mine) {
          queue.push(neighbor);
        }
      }
    }
  }

  return revealed;
}

function revealMines(game) {
  for (const cell of game.cells) {
    if (cell.mine) cell.revealed = true;
  }
}

function markWrongFlags(game) {
  for (const cell of game.cells) {
    cell.wrongFlag = cell.flagged && !cell.mine;
  }
}

function markFlagsOnWin(game) {
  for (const cell of game.cells) {
    if (cell.mine && !cell.flagged) {
      cell.flagged = true;
      game.flagCount += 1;
    }
  }
}

function isWin(game) {
  return game.revealedCount === game.cells.length - game.mineCount;
}
