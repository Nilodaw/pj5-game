const User = require('../models/User');

const rooms = {};
const roomLocks = {}; // mutex per sala — evita col·lisions simultànies
let waitingRoomId = null;

const WAITING_ROOM_TIMEOUT_MS = 5 * 60 * 1000;

// --- Mutex simple basat en promeses ---
// Cada sala té una cua d'execució. makeMove adquireix el lock,
// executa la lògica, i allibera el lock perquè el següent moviment pugui passar.
// Així dos moviments simultanis mai modifiquen el tauler alhora.
function acquireLock(roomId) {
  if (!roomLocks[roomId]) {
    roomLocks[roomId] = Promise.resolve();
  }

  let releaseLock;
  const lockAcquired = new Promise((resolve) => {
    releaseLock = resolve;
  });

  // Encadenem al final de la cua existent
  const previousLock = roomLocks[roomId];
  roomLocks[roomId] = previousLock.then(() => lockAcquired);

  // Esperem que tots els anteriors acabin, i retornem la funció per alliberar
  return previousLock.then(() => releaseLock);
}

function releaseLockForRoom(roomId) {
  // Neteja el lock si la sala ja no existeix
  if (!rooms[roomId]) {
    delete roomLocks[roomId];
  }
}

function createEmptyBoard(size = 6) {
  return Array.from({ length: size }, () => Array(size).fill(null));
}

function generateRoomId() {
  return `room_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
}

function generatePlayerId() {
  return `player_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
}

function createPlayer(username, color) {
  return {
    playerId: generatePlayerId(),
    username,
    color,
    ready: false,
    lastSeen: Date.now()
  };
}

function getRoomById(roomId) {
  return rooms[roomId] || null;
}

function getPlayerFromRoom(room, playerId) {
  if (!room) return null;
  return room.players.find((player) => player.playerId === playerId) || null;
}

function getRoomByUsername(username) {
  return (
    Object.values(rooms).find((room) =>
      room.players.some((player) => player.username === username)
    ) || null
  );
}

function touchPlayer(roomId, playerId) {
  const room = getRoomById(roomId);
  if (!room) return;
  const player = getPlayerFromRoom(room, playerId);
  if (player) player.lastSeen = Date.now();
}

function cleanupDisconnectedPlayers() {
  const now = Date.now();
  const DISCONNECT_THRESHOLD_MS = 30 * 1000;

  for (const roomId of Object.keys(rooms)) {
    const room = rooms[roomId];

    if (room.status !== 'finished') {
      const activePlayers = room.players.filter(
        (p) => now - p.lastSeen < DISCONNECT_THRESHOLD_MS
      );

      if (activePlayers.length < room.players.length) {
        console.log(`[cleanup] Jugadors desconnectats a sala ${roomId}`);
        room.players = activePlayers;

        const newScores = {};
        activePlayers.forEach((p) => {
          newScores[p.playerId] = room.scores[p.playerId] || 0;
        });
        room.scores = newScores;

        if (activePlayers.length === 1 && room.status === 'playing') {
          room.status = 'finished';
          room.winner = activePlayers[0].playerId;
          console.log(`[cleanup] ${activePlayers[0].username} guanya per abandó`);
        }

        if (activePlayers.length === 0) {
          delete rooms[roomId];
          releaseLockForRoom(roomId);
          if (waitingRoomId === roomId) waitingRoomId = null;
          console.log(`[cleanup] Sala ${roomId} eliminada per inactivitat`);
          continue;
        }

        if (room.players.length === 1 && room.status !== 'finished') {
          room.status = 'waiting';
          room.players[0].ready = false;
          waitingRoomId = roomId;
        }
      }
    }

    if (
      room.status === 'waiting' &&
      room.players.length === 1 &&
      now - room.players[0].lastSeen > WAITING_ROOM_TIMEOUT_MS
    ) {
      delete rooms[roomId];
      releaseLockForRoom(roomId);
      if (waitingRoomId === roomId) waitingRoomId = null;
      console.log(`[cleanup] Sala ${roomId} eliminada per timeout de waiting`);
    }
  }
}

setInterval(cleanupDisconnectedPlayers, 15 * 1000);

function cleanupWaitingRoom() {
  if (!waitingRoomId) return;
  const room = rooms[waitingRoomId];
  if (!room || room.players.length >= 2 || room.status !== 'waiting') {
    waitingRoomId = null;
  }
}

function createRoom(username) {
  const roomId = generateRoomId();
  const player = createPlayer(username, 'blue');

  const room = {
    id: roomId,
    status: 'waiting',
    players: [player],
    board: createEmptyBoard(6),
    scores: { [player.playerId]: 0 },
    winner: null,
    statsSaved: false
  };

  rooms[roomId] = room;
  waitingRoomId = roomId;

  return { room, player };
}

function joinOrCreateRoom(username) {
  const existingRoom = getRoomByUsername(username);

  if (existingRoom) {
    const existingPlayer = existingRoom.players.find(
      (player) => player.username === username
    );
    if (existingPlayer) existingPlayer.lastSeen = Date.now();
    return { room: existingRoom, player: existingPlayer };
  }

  cleanupWaitingRoom();

  if (
    waitingRoomId &&
    rooms[waitingRoomId] &&
    rooms[waitingRoomId].players.length < 2 &&
    rooms[waitingRoomId].status === 'waiting'
  ) {
    const room = rooms[waitingRoomId];
    const player = createPlayer(username, 'orange');

    room.players.push(player);
    room.scores[player.playerId] = 0;
    room.status = 'ready_pending';
    waitingRoomId = null;

    return { room, player };
  }

  return createRoom(username);
}

function areAllPlayersReady(room) {
  return room.players.length === 2 && room.players.every((player) => player.ready);
}

function setPlayerReady(roomId, playerId) {
  const room = getRoomById(roomId);
  if (!room) return { ok: false, message: 'Sala no trobada' };

  const player = getPlayerFromRoom(room, playerId);
  if (!player) return { ok: false, message: 'Jugador no vàlid' };

  if (room.status === 'finished') return { ok: false, message: 'La partida ja ha acabat' };

  player.ready = true;
  player.lastSeen = Date.now();

  if (areAllPlayersReady(room)) {
    room.status = 'playing';
  } else if (room.players.length === 2) {
    room.status = 'ready_pending';
  }

  return { ok: true, room };
}

function getBoardStats(room) {
  let filledCells = 0;
  const totalCells = room.board.length * room.board[0].length;

  for (let row = 0; row < room.board.length; row++) {
    for (let col = 0; col < room.board[row].length; col++) {
      if (room.board[row][col] !== null) filledCells++;
    }
  }

  return { filledCells, totalCells };
}

function calculateWinner(room) {
  const player1 = room.players[0];
  const player2 = room.players[1];

  const score1 = room.scores[player1.playerId] || 0;
  const score2 = room.scores[player2.playerId] || 0;

  if (score1 > score2) return player1.playerId;
  if (score2 > score1) return player2.playerId;
  return 'draw';
}

async function saveRoomStats(room) {
  if (room.statsSaved || room.players.length !== 2) return;

  const [player1, player2] = room.players;

  await User.updateOne({ username: player1.username }, { $inc: { gamesPlayed: 1 } });
  await User.updateOne({ username: player2.username }, { $inc: { gamesPlayed: 1 } });

  if (room.winner === 'draw') {
    await User.updateOne({ username: player1.username }, { $inc: { draws: 1 } });
    await User.updateOne({ username: player2.username }, { $inc: { draws: 1 } });
  } else {
    const winnerPlayer = room.players.find((p) => p.playerId === room.winner);
    if (winnerPlayer) {
      await User.updateOne({ username: winnerPlayer.username }, { $inc: { wins: 1 } });
    }
  }

  room.statsSaved = true;
}

// makeMove amb mutex — garanteix que mai dos moviments modifiquen
// el tauler alhora, ni en col·lisions per la mateixa casella
async function makeMove(roomId, playerId, row, col) {
  // Adquirim el lock per aquesta sala — esperem que l'anterior moviment acabi
  const release = await acquireLock(roomId);

  try {
    const room = getRoomById(roomId);
    if (!room) return { ok: false, message: 'Sala no trobada' };
    if (room.status !== 'playing') return { ok: false, message: 'La partida encara no ha començat' };

    const player = getPlayerFromRoom(room, playerId);
    if (!player) return { ok: false, message: 'Jugador no vàlid' };

    if (
      row < 0 || row >= room.board.length ||
      col < 0 || col >= room.board[0].length
    ) return { ok: false, message: 'Moviment fora del tauler' };

    // Amb el mutex actiu, aquesta comprovació és ara atòmica:
    // si dos jugadors arriben alhora a la mateixa casella,
    // el segon trobarà la casella ja ocupada i rebrà un error clar
    if (room.board[row][col] !== null) {
      return { ok: false, message: 'Casella ja ocupada per un altre jugador' };
    }

    room.board[row][col] = playerId;
    room.scores[playerId] = (room.scores[playerId] || 0) + 1;
    player.lastSeen = Date.now();

    const stats = getBoardStats(room);
    if (stats.filledCells === stats.totalCells) {
      room.status = 'finished';
      room.winner = calculateWinner(room);
      await saveRoomStats(room);
    }

    return { ok: true, message: 'Moviment correcte', room };

  } finally {
    // Sempre alliberem el lock, fins i tot si hi ha un error
    release();
    releaseLockForRoom(roomId);
  }
}

function resetRoom(roomId) {
  const room = getRoomById(roomId);
  if (!room) return { ok: false, message: 'Sala no trobada' };
  if (room.players.length !== 2) return { ok: false, message: 'No hi ha dos jugadors a la sala' };

  room.board = createEmptyBoard(6);
  room.winner = null;
  room.status = 'ready_pending';
  room.statsSaved = false;

  room.players.forEach((player) => {
    player.ready = false;
    player.lastSeen = Date.now();
    room.scores[player.playerId] = 0;
  });

  return { ok: true, room };
}

function getRoomState(roomId) {
  const room = getRoomById(roomId);
  if (!room) return null;

  return {
    id: room.id,
    status: room.status,
    players: room.players,
    board: room.board,
    scores: room.scores,
    winner: room.winner
  };
}

module.exports = {
  joinOrCreateRoom,
  getRoomById,
  getPlayerFromRoom,
  getRoomByUsername,
  setPlayerReady,
  makeMove,
  resetRoom,
  getRoomState,
  touchPlayer
};