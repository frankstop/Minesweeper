import assert from "node:assert/strict";
import { createGame, revealCell, toggleFlag, getNeighbors } from "./src/game-core.js";

function rng(seed = 1) {
  let value = seed;
  return () => {
    value = (value * 48271) % 0x7fffffff;
    return value / 0x7fffffff;
  };
}

{
  const game = createGame("easy", rng(42));
  const result = revealCell(game, 40);
  assert.equal(result.lost, undefined);
  assert.equal(game.cells[40].mine, false);
  assert.equal(game.status, "playing");
  for (const index of getNeighbors(game, 40)) {
    assert.equal(game.cells[index].mine, false);
  }
}

{
  const game = createGame("medium", rng(3));
  toggleFlag(game, 0);
  assert.equal(game.cells[0].flagged, true);
  const result = revealCell(game, 0);
  assert.equal(result.changed, false);
  assert.equal(game.cells[0].revealed, false);
  toggleFlag(game, 0);
  assert.equal(game.cells[0].flagged, false);
}

{
  const game = createGame("easy", rng(9));
  revealCell(game, 0);
  for (const cell of game.cells) {
    if (!cell.mine) cell.revealed = true;
  }
  game.revealedCount = game.cells.length - game.mineCount - 1;
  const target = game.cells.find((cell) => !cell.mine);
  target.revealed = false;
  const result = revealCell(game, target.index);
  assert.equal(result.won, true);
  assert.equal(game.status, "won");
}

{
  const game = createGame("hard", rng(12));
  revealCell(game, 17);
  assert.equal(game.cells.filter((cell) => cell.mine).length, 99);
}
