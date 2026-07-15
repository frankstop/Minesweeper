import { DIFFICULTIES, createGame, revealCell, toggleFlag } from "./game-core.js";

const STORAGE_KEYS = {
  level: "minesweeper.level",
  best: "minesweeper.best",
};

const boardEl = document.querySelector("[data-board]");
const levelButtons = [...document.querySelectorAll("[data-level]")];
const newButton = document.querySelector("[data-new]");
const flagModeButton = document.querySelector("[data-flag-mode]");
const soundButton = document.querySelector("[data-sound]");
const mineCountEl = document.querySelector("[data-mines]");
const timeEl = document.querySelector("[data-time]");
const messageEl = document.querySelector("[data-message]");
const bestEl = document.querySelector("[data-best]");
const liveEl = document.querySelector("[data-live]");

let level = localStorage.getItem(STORAGE_KEYS.level) || "easy";
let game = createGame(level);
let flagMode = false;
let soundOn = false;
let activeIndex = 0;
let startTime = 0;
let elapsed = 0;
let timerId = null;
let audioContext = null;

function startNewGame(nextLevel = level) {
  stopTimer();
  level = nextLevel;
  localStorage.setItem(STORAGE_KEYS.level, level);
  game = createGame(level);
  activeIndex = 0;
  elapsed = 0;
  messageEl.dataset.state = "ready";
  messageEl.textContent = "Pick a tile to begin.";
  updateLevelButtons();
  renderBoard();
  updateStats();
  announce("New game ready.");
  if (window.embedAnalytics) window.embedAnalytics.startRun("Minesweeper");
}

function renderBoard() {
  boardEl.innerHTML = "";
  boardEl.style.setProperty("--columns", game.width);
  boardEl.dataset.level = game.level;
  boardEl.setAttribute("aria-label", `${DIFFICULTIES[game.level].label} board, ${game.width} by ${game.height}`);

  const fragment = document.createDocumentFragment();
  for (const cell of game.cells) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = getCellClass(cell);
    button.dataset.index = String(cell.index);
    button.tabIndex = cell.index === activeIndex ? 0 : -1;
    button.setAttribute("aria-label", getCellLabel(cell));
    button.setAttribute("aria-pressed", cell.flagged ? "true" : "false");
    button.textContent = getCellText(cell);
    button.addEventListener("click", onCellClick);
    button.addEventListener("contextmenu", onCellContext);
    button.addEventListener("keydown", onCellKeydown);
    button.addEventListener("focus", () => {
      activeIndex = cell.index;
      updateTabStops();
    });
    fragment.append(button);
  }
  boardEl.append(fragment);
}

function updateBoard() {
  const buttons = [...boardEl.querySelectorAll(".cell")];
  for (const button of buttons) {
    const index = Number(button.dataset.index);
    const cell = game.cells[index];
    button.className = getCellClass(cell);
    button.textContent = getCellText(cell);
    button.setAttribute("aria-label", getCellLabel(cell));
    button.setAttribute("aria-pressed", cell.flagged ? "true" : "false");
    button.disabled = game.status === "won" || game.status === "lost";
  }
  updateTabStops();
}

function onCellClick(event) {
  const index = Number(event.currentTarget.dataset.index);
  activeIndex = index;
  if (flagMode) {
    doFlag(index);
  } else {
    doReveal(index);
  }
}

function onCellContext(event) {
  event.preventDefault();
  const index = Number(event.currentTarget.dataset.index);
  activeIndex = index;
  doFlag(index);
}

function onCellKeydown(event) {
  const index = Number(event.currentTarget.dataset.index);
  const next = getKeyboardTarget(index, event.key);

  if (next !== null) {
    event.preventDefault();
    focusCell(next);
    return;
  }

  if (event.key === "f" || event.key === "F") {
    event.preventDefault();
    doFlag(index);
    return;
  }

  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    flagMode ? doFlag(index) : doReveal(index);
  }
}

function doReveal(index) {
  if (game.status === "ready") startTimer();
  const result = revealCell(game, index);
  if (!result.changed && game.status === "ready") stopTimer();
  if (result.changed) playTone(result.lost ? "loss" : "reveal");

  if (result.lost) {
    stopTimer();
    if (window.embedAnalytics) window.embedAnalytics.endRun("lose");
    messageEl.dataset.state = "lost";
    messageEl.textContent = "Game over. Mine found.";
    announce("Game over. Mine found.");
  } else if (result.won) {
    stopTimer();
    if (window.embedAnalytics) window.embedAnalytics.endRun("win");
    saveBestTime();
    messageEl.dataset.state = "won";
    messageEl.textContent = "You win. Every safe tile is clear.";
    announce("You win. Every safe tile is clear.");
    playTone("win");
  } else if (result.changed) {
    messageEl.dataset.state = "playing";
    messageEl.textContent = "Keep clearing safe tiles.";
  }

  updateBoard();
  updateStats();
}

function doFlag(index) {
  const result = toggleFlag(game, index);
  if (!result.changed) return;
  playTone("flag");
  messageEl.dataset.state = "playing";
  messageEl.textContent = result.flagged ? "Flag placed." : "Flag removed.";
  updateBoard();
  updateStats();
}

function startTimer() {
  if (timerId) return;
  startTime = Date.now() - elapsed * 1000;
  timerId = window.setInterval(() => {
    elapsed = Math.floor((Date.now() - startTime) / 1000);
    timeEl.textContent = formatTime(elapsed);
  }, 250);
}

function stopTimer() {
  if (timerId) window.clearInterval(timerId);
  timerId = null;
}

function updateStats() {
  const remaining = Math.max(0, game.mineCount - game.flagCount);
  mineCountEl.textContent = String(remaining).padStart(2, "0");
  timeEl.textContent = formatTime(elapsed);
  flagModeButton.setAttribute("aria-pressed", flagMode ? "true" : "false");
  soundButton.setAttribute("aria-pressed", soundOn ? "true" : "false");
  soundButton.textContent = soundOn ? "Sound on" : "Sound off";
  bestEl.textContent = getBestLabel();
}

function updateLevelButtons() {
  for (const button of levelButtons) {
    const active = button.dataset.level === level;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
  }
}

function updateTabStops() {
  for (const button of boardEl.querySelectorAll(".cell")) {
    button.tabIndex = Number(button.dataset.index) === activeIndex ? 0 : -1;
  }
}

function focusCell(index) {
  activeIndex = index;
  updateTabStops();
  boardEl.querySelector(`[data-index="${index}"]`)?.focus();
}

function getKeyboardTarget(index, key) {
  const x = index % game.width;
  const y = Math.floor(index / game.width);
  if (key === "ArrowLeft" && x > 0) return index - 1;
  if (key === "ArrowRight" && x < game.width - 1) return index + 1;
  if (key === "ArrowUp" && y > 0) return index - game.width;
  if (key === "ArrowDown" && y < game.height - 1) return index + game.width;
  if (key === "Home") return y * game.width;
  if (key === "End") return y * game.width + game.width - 1;
  return null;
}

function getCellClass(cell) {
  const parts = ["cell"];
  if (cell.revealed) parts.push("is-revealed");
  if (cell.flagged) parts.push("is-flagged");
  if (cell.mine && cell.revealed) parts.push("is-mine");
  if (cell.exploded) parts.push("is-exploded");
  if (cell.wrongFlag) parts.push("is-wrong");
  if (cell.revealed && cell.adjacent > 0) parts.push(`n-${cell.adjacent}`);
  return parts.join(" ");
}

function getCellText(cell) {
  if (cell.wrongFlag) return "✕";
  if (cell.flagged) return "⚑";
  if (!cell.revealed) return "";
  if (cell.mine) return "●";
  return cell.adjacent > 0 ? String(cell.adjacent) : "";
}

function getCellLabel(cell) {
  const row = Math.floor(cell.index / game.width) + 1;
  const col = (cell.index % game.width) + 1;
  const place = `row ${row}, column ${col}`;
  if (cell.wrongFlag) return `Incorrect flag at ${place}`;
  if (cell.flagged) return `Flagged tile at ${place}`;
  if (!cell.revealed) return `Hidden tile at ${place}`;
  if (cell.mine && cell.exploded) return `Mine that ended the game at ${place}`;
  if (cell.mine) return `Mine at ${place}`;
  if (cell.adjacent === 0) return `Empty revealed tile at ${place}`;
  return `Revealed tile at ${place}, ${cell.adjacent} nearby mines`;
}

function formatTime(value) {
  const minutes = Math.floor(value / 60);
  const seconds = value % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function getBestTimes() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.best) || "{}");
  } catch {
    return {};
  }
}

function saveBestTime() {
  const best = getBestTimes();
  if (!best[level] || elapsed < best[level]) {
    best[level] = elapsed;
    localStorage.setItem(STORAGE_KEYS.best, JSON.stringify(best));
  }
}

function getBestLabel() {
  const best = getBestTimes()[level];
  return best ? formatTime(best) : "none yet";
}

function announce(text) {
  liveEl.textContent = text;
}

function playTone(type) {
  if (!soundOn) return;
  audioContext ||= new AudioContext();
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  const tones = {
    reveal: [420, 0.04],
    flag: [520, 0.06],
    win: [740, 0.16],
    loss: [180, 0.2],
  };
  const [frequency, duration] = tones[type] || tones.reveal;
  oscillator.frequency.value = frequency;
  gain.gain.value = 0.035;
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + duration);
}

levelButtons.forEach((button) => {
  button.addEventListener("click", () => startNewGame(button.dataset.level));
});

newButton.addEventListener("click", () => startNewGame(level));

flagModeButton.addEventListener("click", () => {
  flagMode = !flagMode;
  flagModeButton.classList.toggle("is-active", flagMode);
  updateStats();
  announce(flagMode ? "Flag mode on." : "Flag mode off.");
});

soundButton.addEventListener("click", () => {
  soundOn = !soundOn;
  updateStats();
  playTone("flag");
});

startNewGame(level);
