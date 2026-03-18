const LEVELS = [
  { id: 1, size: 4, cows: 4, givenCount: 1, title: "第 1 关", subtitle: "4 x 4 颜色入门" },
  { id: 2, size: 5, cows: 5, givenCount: 1, title: "第 2 关", subtitle: "5 x 5 单牛分区" },
  { id: 3, size: 5, cows: 5, givenCount: 1, title: "第 3 关", subtitle: "5 x 5 进阶推理" },
  { id: 4, size: 6, cows: 6, givenCount: 1, title: "第 4 关", subtitle: "6 x 6 连续色块" },
  { id: 5, size: 6, cows: 6, givenCount: 1, title: "第 5 关", subtitle: "6 x 6 终局挑战" },
];

const REGION_COLORS = [
  "#f6d7c3",
  "#dce8c8",
  "#cfe2f3",
  "#ead9f7",
  "#f8e6b8",
  "#d5ece6",
  "#f7d6dd",
  "#d9d6f5",
  "#e6dfc8",
];

const boardElement = document.getElementById("board");
const statusText = document.getElementById("statusText");
const markedCountLabel = document.getElementById("markedCountLabel");
const cowCountLabel = document.getElementById("cowCountLabel");
const boardSizeLabel = document.getElementById("boardSizeLabel");
const livesLabel = document.getElementById("livesLabel");
const newGameButton = document.getElementById("newGameButton");
const nextLevelButton = document.getElementById("nextLevelButton");
const levelTitle = document.getElementById("levelTitle");
const levelSubtitle = document.getElementById("levelSubtitle");
const completionModal = document.getElementById("completionModal");
const completionTitle = document.getElementById("completionTitle");
const completionMessage = document.getElementById("completionMessage");
const completionAction = document.getElementById("completionAction");
const completionClose = document.getElementById("completionClose");
const celebrationLayer = document.getElementById("celebrationLayer");

let gameState = null;
let currentLevelIndex = 0;
let unlockedLevelIndex = 0;

function showCompletionModal() {
  const lastLevel = currentLevelIndex === LEVELS.length - 1;
  completionTitle.textContent = lastLevel ? "全部完成" : `${LEVELS[currentLevelIndex].title} 完成`;
  completionMessage.textContent = lastLevel
    ? "这 5 关的牛都已经找完了。要不要再来一轮？"
    : `这一关已经清掉了，准备进入 ${LEVELS[currentLevelIndex + 1].title}。`;
  completionAction.textContent = lastLevel ? "重新开始" : "继续下一关";
  completionModal.hidden = false;
  celebrationLayer.classList.remove("burst");
  void celebrationLayer.offsetWidth;
  celebrationLayer.classList.add("burst");
}

function showFailureModal() {
  completionTitle.textContent = `${LEVELS[currentLevelIndex].title} 失败`;
  completionMessage.textContent = "三次机会已经用完了，这一关需要重新挑战。";
  completionAction.textContent = "重开本关";
  completionModal.hidden = false;
  celebrationLayer.classList.remove("burst");
}

function hideCompletionModal() {
  completionModal.hidden = true;
}

function handleCompletionAction() {
  hideCompletionModal();
  if (gameState?.failed) {
    startLevel(currentLevelIndex);
    return;
  }
  if (currentLevelIndex === LEVELS.length - 1) {
    unlockedLevelIndex = 0;
    startLevel(0);
    return;
  }
  startLevel(currentLevelIndex + 1);
}

function createEmptyBoard(size) {
  return Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, col) => ({
      row,
      col,
      isCow: false,
      givenCow: false,
      confirmedCow: false,
      excluded: false,
      wrongGuess: false,
      regionId: -1,
      regionColor: "",
    }))
  );
}

function getNeighbors(size, row, col) {
  const cells = [];
  for (let r = row - 1; r <= row + 1; r += 1) {
    for (let c = col - 1; c <= col + 1; c += 1) {
      if (r === row && c === col) {
        continue;
      }
      if (r >= 0 && r < size && c >= 0 && c < size) {
        cells.push([r, c]);
      }
    }
  }
  return cells;
}

function getOrthogonalNeighbors(size, row, col) {
  return [
    [row - 1, col],
    [row + 1, col],
    [row, col - 1],
    [row, col + 1],
  ].filter(([r, c]) => r >= 0 && r < size && c >= 0 && c < size);
}

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function canPlaceCow(board, row, col) {
  const size = board.length;

  for (let index = 0; index < size; index += 1) {
    if (board[row][index].isCow || board[index][col].isCow) {
      return false;
    }
  }

  return getNeighbors(size, row, col).every(([r, c]) => !board[r][c].isCow);
}

function placeCows(size, cowCount) {
  for (let attempt = 0; attempt < 1500; attempt += 1) {
    const board = createEmptyBoard(size);
    const positions = [];
    const order = shuffle(
      Array.from({ length: size * size }, (_, index) => [Math.floor(index / size), index % size])
    );

    for (const [row, col] of order) {
      if (positions.length >= cowCount) {
        break;
      }
      if (canPlaceCow(board, row, col)) {
        board[row][col].isCow = true;
        positions.push([row, col]);
      }
    }

    if (positions.length === cowCount) {
      return { board, positions };
    }
  }

  throw new Error("无法生成合法棋盘，请重试。");
}

function buildRegions(board, positions, anchorCow) {
  const size = board.length;
  const anchorKey = `${anchorCow[0]}-${anchorCow[1]}`;
  const totalCells = size * size - 1;
  const seededPositions = positions.filter(([row, col]) => `${row}-${col}` !== anchorKey);
  const regions = seededPositions.map(([row, col], index) => ({
    id: index,
    cells: [[row, col]],
    frontier: [[row, col]],
  }));
  const assigned = new Set(seededPositions.map(([row, col]) => `${row}-${col}`));

  while (assigned.size < totalCells) {
    let expanded = false;

    for (const region of shuffle([...regions])) {
      const frontierCells = shuffle([...region.frontier]);

      for (const [row, col] of frontierCells) {
        const options = shuffle(getOrthogonalNeighbors(size, row, col)).filter(
          ([nextRow, nextCol]) =>
            `${nextRow}-${nextCol}` !== anchorKey && !assigned.has(`${nextRow}-${nextCol}`)
        );

        if (options.length === 0) {
          continue;
        }

        const [targetRow, targetCol] = options[0];
        region.cells.push([targetRow, targetCol]);
        region.frontier.push([targetRow, targetCol]);
        assigned.add(`${targetRow}-${targetCol}`);
        expanded = true;
        break;
      }
    }

    if (!expanded) {
      return null;
    }
  }

  for (const region of regions) {
    for (const [row, col] of region.cells) {
      board[row][col].regionId = region.id;
      board[row][col].regionColor = REGION_COLORS[region.id % REGION_COLORS.length];
    }
  }

  return regions.map((region) => ({
    id: region.id,
    color: REGION_COLORS[region.id % REGION_COLORS.length],
    cells: region.cells,
  }));
}

function pickRandomSubsets(items, subsetSize, maxSamples = 20) {
  const result = [];
  const seen = new Set();

  if (subsetSize >= items.length) {
    return [items];
  }

  for (let attempt = 0; attempt < maxSamples * 4 && result.length < maxSamples; attempt += 1) {
    const subset = shuffle([...items]).slice(0, subsetSize);
    const signature = subset
      .map(([row, col]) => `${row}-${col}`)
      .sort()
      .join("|");

    if (seen.has(signature)) {
      continue;
    }

    seen.add(signature);
    result.push(subset);
  }

  return result;
}

function canPlaceWithPlaced(placed, row, col) {
  return placed.every(([placedRow, placedCol]) => {
    const sameRow = placedRow === row;
    const sameCol = placedCol === col;
    const touching = Math.abs(placedRow - row) <= 1 && Math.abs(placedCol - col) <= 1;
    return !sameRow && !sameCol && !touching;
  });
}

function countSolutions(regions, fixedCows, limit = 2) {
  const placed = [];
  const usedRows = new Set();
  const usedCols = new Set();
  let solutions = 0;

  for (const [row, col] of fixedCows) {
    if (usedRows.has(row) || usedCols.has(col)) {
      return limit;
    }
    if (!canPlaceWithPlaced(placed, row, col)) {
      return limit;
    }
    usedRows.add(row);
    usedCols.add(col);
    placed.push([row, col]);
  }

  const unresolvedRegions = [...regions].sort((a, b) => a.cells.length - b.cells.length);

  function search(regionIndex) {
    if (solutions >= limit) {
      return;
    }

    if (regionIndex >= unresolvedRegions.length) {
      solutions += 1;
      return;
    }

    const region = unresolvedRegions[regionIndex];
    for (const [row, col] of shuffle([...region.cells])) {
      if (usedRows.has(row) || usedCols.has(col)) {
        continue;
      }
      if (!canPlaceWithPlaced(placed, row, col)) {
        continue;
      }

      placed.push([row, col]);
      usedRows.add(row);
      usedCols.add(col);
      search(regionIndex + 1);
      placed.pop();
      usedRows.delete(row);
      usedCols.delete(col);

      if (solutions >= limit) {
        return;
      }
    }
  }

  search(0);
  return solutions;
}

function createLevelBoard(level) {
  const { size, cows, givenCount } = level;

  for (let attempt = 0; attempt < 12000; attempt += 1) {
    const { board, positions } = placeCows(size, cows);
    const candidateSets = pickRandomSubsets(positions, givenCount);
    for (const subset of candidateSets) {
      const anchorCow = subset[0];
      const regions = buildRegions(board, positions, anchorCow);
      if (!regions) {
        continue;
      }
      const givenCows = [anchorCow];
      const solutionCount = countSolutions(regions, givenCows, 2);
      if (solutionCount === 1) {
        return { board, regions, givenCows };
      }
    }
  }

  throw new Error("当前关卡暂时没找到带颜色提示的唯一解布局，请重开。");
}

function updateStatus(message) {
  statusText.textContent = message;
}

function updateCounts(state) {
  let confirmedCount = 0;
  for (let row = 0; row < state.size; row += 1) {
    for (let col = 0; col < state.size; col += 1) {
      const cell = state.board[row][col];
      if (cell.givenCow || cell.confirmedCow) {
        confirmedCount += 1;
      }
    }
  }
  markedCountLabel.textContent = String(confirmedCount);
}

function renderLives(state) {
  livesLabel.textContent = `${"❤️".repeat(state.lives)}${"🖤".repeat(state.maxLives - state.lives)}`;
}

function updateLevelMeta(level) {
  levelTitle.textContent = level.title;
  levelSubtitle.textContent = level.subtitle;
  boardSizeLabel.textContent = `${level.size} x ${level.size}`;
  cowCountLabel.textContent = String(level.cows);
}

function setNextLevelButtonState() {
  const lastLevel = currentLevelIndex >= LEVELS.length - 1;
  const locked = currentLevelIndex >= unlockedLevelIndex;
  nextLevelButton.disabled = locked || lastLevel;
}

function checkWin(state) {
  let allCowsFound = true;

  for (let row = 0; row < state.size; row += 1) {
    for (let col = 0; col < state.size; col += 1) {
      const cell = state.board[row][col];
      if (cell.isCow && !cell.givenCow && !cell.confirmedCow) {
        allCowsFound = false;
      }
    }
  }

  updateCounts(state);
  if (!allCowsFound) {
    return;
  }

  state.finished = true;
  state.failed = false;
  unlockedLevelIndex = Math.max(unlockedLevelIndex, Math.min(currentLevelIndex + 1, LEVELS.length - 1));
  setNextLevelButtonState();

  if (currentLevelIndex === LEVELS.length - 1) {
    updateStatus("全部关卡完成，你已经把所有颜色里的牛都找出来了。");
  } else {
    updateStatus("本关完成，下一关已解锁。");
  }

  showCompletionModal();
}

function handleExclude(row, col) {
  const state = gameState;
  if (!state || state.finished) {
    return;
  }

  const cell = state.board[row][col];
  if (cell.givenCow || cell.confirmedCow) {
    return;
  }

  cell.excluded = !cell.excluded;
  cell.wrongGuess = false;
  updateStatus(cell.excluded ? "已留下“这里没有牛”的记号。" : "已取消记号。");
  renderBoard();
}

function handleConfirmCow(row, col) {
  const state = gameState;
  if (!state || state.finished) {
    return;
  }

  const cell = state.board[row][col];
  if (cell.givenCow || cell.confirmedCow) {
    return;
  }

  if (!cell.isCow) {
    cell.wrongGuess = true;
    state.lives -= 1;
    renderLives(state);

    if (state.lives <= 0) {
      state.finished = true;
      state.failed = true;
      updateStatus("三次机会已用完，本关失败。");
      showFailureModal();
    } else {
      updateStatus(`这里不是牛，判断错误。还剩 ${state.lives} 次机会。`);
    }

    renderBoard();
    return;
  }

  cell.confirmedCow = true;
  cell.excluded = false;
  cell.wrongGuess = false;
  checkWin(state);

  if (!state.finished) {
    updateStatus("确认成功，这个颜色区域里的牛找到了。");
  }

  renderBoard();
}

function renderBoard() {
  const state = gameState;
  const level = LEVELS[currentLevelIndex];
  boardElement.innerHTML = "";
  boardElement.style.gridTemplateColumns = `repeat(${state.size}, minmax(0, 1fr))`;
  updateLevelMeta(level);
  updateCounts(state);
  renderLives(state);

  for (let row = 0; row < state.size; row += 1) {
    for (let col = 0; col < state.size; col += 1) {
      const cell = state.board[row][col];
      const button = document.createElement("button");
      button.type = "button";
      button.className = "cell";
      button.style.setProperty("--cell-base", cell.regionColor || "#efe4cf");

      if (cell.givenCow) {
        button.classList.add("given-cow");
      } else if (cell.confirmedCow) {
        button.classList.add("flagged");
      } else {
        button.classList.add("empty");
      }

      if (cell.excluded) {
        button.classList.add("excluded");
      }
      if (cell.wrongGuess) {
        button.classList.add("wrong-guess");
      }

      const ariaLabel = cell.givenCow
        ? `第 ${row + 1} 行，第 ${col + 1} 列，已给出的牛`
        : cell.confirmedCow
          ? `第 ${row + 1} 行，第 ${col + 1} 列，已确认是牛，颜色区域 ${cell.regionId + 1}`
          : cell.excluded
            ? `第 ${row + 1} 行，第 ${col + 1} 列，已标记没有牛，颜色区域 ${cell.regionId + 1}`
            : `第 ${row + 1} 行，第 ${col + 1} 列，待判断，颜色区域 ${cell.regionId + 1}`;
      button.setAttribute("aria-label", ariaLabel);

      button.addEventListener("click", () => handleExclude(row, col));
      button.addEventListener("dblclick", (event) => {
        event.preventDefault();
        handleConfirmCow(row, col);
      });

      boardElement.appendChild(button);
    }
  }
}

function startLevel(levelIndex) {
  currentLevelIndex = levelIndex;
  const level = LEVELS[levelIndex];
  const { board, regions, givenCows } = createLevelBoard(level);

  for (const [row, col] of givenCows) {
    board[row][col].givenCow = true;
    board[row][col].regionId = -1;
    board[row][col].regionColor = "";
  }

  gameState = {
    size: level.size,
    cowCount: level.cows,
    board,
    regions,
    finished: false,
    failed: false,
    maxLives: 3,
    lives: 3,
  };

  hideCompletionModal();
  updateStatus(
    `${level.title} 开始。首头已知牛不参与颜色区域，其余每个连续颜色区域里恰好有 1 头牛。`
  );
  setNextLevelButtonState();
  renderBoard();
}

newGameButton.addEventListener("click", () => startLevel(currentLevelIndex));
nextLevelButton.addEventListener("click", () => {
  if (currentLevelIndex < unlockedLevelIndex && currentLevelIndex < LEVELS.length - 1) {
    startLevel(currentLevelIndex + 1);
  }
});
completionAction.addEventListener("click", handleCompletionAction);
completionClose.addEventListener("click", hideCompletionModal);

startLevel(0);
