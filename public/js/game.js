// game.js — Fetch API amb async/await, Promise.all, Promise.race i gestió de col·lisions (409)

const boardElement = document.getElementById('board');
const scoreboardElement = document.getElementById('scoreboard');
const statusElement = document.getElementById('game-status');
const winnerBoxElement = document.getElementById('winner-box');
const playerColorElement = document.getElementById('player-color');
const readyButton = document.getElementById('ready-button');
const resetButton = document.getElementById('reset-button');

// Helper: fetch amb timeout usant Promise.race
function fetchWithTimeout(url, options = {}, ms = 5000) {
  const timeout = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('Timeout de xarxa')), ms)
  );
  return Promise.race([fetch(url, options), timeout]);
}

function getPlayerById(players, id) {
  return players.find((player) => player.playerId === id) || null;
}

function getColorClassFromOwner(ownerId, players) {
  if (!ownerId) return '';
  const owner = getPlayerById(players, ownerId);
  if (!owner) return '';
  return owner.color === 'blue' ? 'cell-blue' : 'cell-orange';
}

function canCurrentPlayerPlay(state) {
  return state.status === 'playing';
}

function renderBoard(state) {
  boardElement.innerHTML = '';

  for (let row = 0; row < state.board.length; row++) {
    for (let col = 0; col < state.board[row].length; col++) {
      const cell = document.createElement('button');
      cell.className = 'cell';

      const ownerId = state.board[row][col];
      const colorClass = getColorClassFromOwner(ownerId, state.players);

      if (colorClass) cell.classList.add(colorClass);

      if (ownerId || state.status === 'finished' || !canCurrentPlayerPlay(state)) {
        cell.disabled = true;
      }

      cell.addEventListener('click', async () => {
        await sendMove(row, col);
      });

      boardElement.appendChild(cell);
    }
  }
}

function renderScoreboard(state) {
  scoreboardElement.innerHTML = '';

  state.players.forEach((player) => {
    const score = state.scores[player.playerId] || 0;
    const readyText = player.ready ? ' ✓ llest' : ' ⏳ esperant';
    const p = document.createElement('p');
    p.textContent = `${player.username} (${player.color}): ${score}${readyText}`;
    scoreboardElement.appendChild(p);
  });
}

function renderStatus(state) {
  statusElement.textContent = `Estat: ${state.status}`;
  const me = getPlayerById(state.players, playerId);
  if (me) {
    playerColorElement.textContent = `El teu color és: ${me.color}`;
  }
}

function renderWinner(state) {
  winnerBoxElement.innerHTML = '';
  if (state.status !== 'finished') return;

  const p = document.createElement('p');
  if (state.winner === 'draw') {
    p.textContent = 'Resultat final: empat';
  } else {
    const winnerPlayer = getPlayerById(state.players, state.winner);
    p.textContent = winnerPlayer
      ? `Guanyador: ${winnerPlayer.username}`
      : 'Partida finalitzada';
  }
  winnerBoxElement.appendChild(p);
}

function renderReadyButton(state) {
  const me = getPlayerById(state.players, playerId);
  if (!me || state.status === 'finished' || state.status === 'playing') {
    readyButton.style.display = 'none';
    return;
  }
  readyButton.style.display = 'inline-block';
  if (me.ready) {
    readyButton.disabled = true;
    readyButton.textContent = "Esperant l'altre jugador...";
  } else {
    readyButton.disabled = false;
    readyButton.textContent = 'Listo';
  }
}

function renderResetButton(state) {
  resetButton.style.display = state.status === 'finished' ? 'inline-block' : 'none';
  resetButton.disabled = false;
}

function renderGame(state) {
  renderBoard(state);
  renderScoreboard(state);
  renderStatus(state);
  renderWinner(state);
  renderReadyButton(state);
  renderResetButton(state);
}

async function fetchState() {
  try {
    const response = await fetchWithTimeout(`/game/api/state/${roomId}`, {}, 5000);
    const data = await response.json();
    if (data.ok) renderGame(data.state);
  } catch (error) {
    console.error('Error obtenint estat:', error.message);
  }
}

// Promise.all — envia el moviment i fa un prefetch de l'estat en paral·lel
async function sendMove(row, col) {
  try {
    const movePromise = fetchWithTimeout(`/game/api/move/${roomId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerId, row, col })
    });

    // Promise.all: moviment + prefetch de l'estat simultàniament
    const [moveResponse] = await Promise.all([
      movePromise,
      fetchWithTimeout(`/game/api/state/${roomId}`)
    ]);

    // Gestió de col·lisió: 409 = dos jugadors han intentat la mateixa casella alhora
    if (moveResponse.status === 409) {
      console.warn('[col·lisió] Casella ocupada simultàniament — actualitzant tauler');
      // Refresquem l'estat per mostrar l'estat real del tauler immediatament
      await fetchState();
      return;
    }

    const data = await moveResponse.json();
    if (data.ok) {
      await fetchState();
    } else {
      console.warn('Moviment rebutjat:', data.message);
    }

  } catch (error) {
    console.error('Error enviant moviment:', error.message);
  }
}

// Promise.race — envia ready amb timeout de 4s
async function sendReady() {
  try {
    const response = await Promise.race([
      fetch(`/game/api/ready/${roomId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId })
      }),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Timeout ready')), 4000)
      )
    ]);

    const data = await response.json();
    if (data.ok) await fetchState();
  } catch (error) {
    console.error('Error enviant ready:', error.message);
  }
}

async function sendReset() {
  try {
    const response = await fetchWithTimeout(`/game/api/reset/${roomId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });
    const data = await response.json();
    if (data.ok) await fetchState();
  } catch (error) {
    console.error('Error reiniciant partida:', error.message);
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  readyButton.addEventListener('click', async () => await sendReady());
  resetButton.addEventListener('click', async () => await sendReset());

  await Promise.all([fetchState()]);

  // Polling cada 1s
  setInterval(async () => {
    await fetchState();
  }, 1000);
});