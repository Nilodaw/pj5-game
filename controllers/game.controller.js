const User = require('../models/User');
const roomService = require('../services/room.service');

function showLobby(req, res) {
  const { username, roomId, playerId } = req.query;

  if (!username) {
    return res.redirect('/');
  }

  if (roomId && playerId) {
    const room = roomService.getRoomById(roomId);

    if (!room) {
      return res.redirect('/');
    }

    const player = roomService.getPlayerFromRoom(room, playerId);

    if (!player) {
      return res.redirect('/');
    }

    return res.render('lobby', { username, room, player });
  }

  const result = roomService.joinOrCreateRoom(username);

  return res.redirect(
    `/game/lobby?username=${encodeURIComponent(username)}&roomId=${encodeURIComponent(result.room.id)}&playerId=${encodeURIComponent(result.player.playerId)}`
  );
}

function showGame(req, res) {
  const { username, playerId, roomId } = req.query;

  if (!username || !playerId || !roomId) {
    return res.redirect('/');
  }

  const room = roomService.getRoomById(roomId);

  if (!room) {
    return res.redirect('/');
  }

  const player = roomService.getPlayerFromRoom(room, playerId);

  if (!player) {
    return res.redirect('/');
  }

  return res.render('game', { username, playerId, roomId });
}

function showRanking(req, res) {
  res.render('ranking');
}

async function getRanking(req, res) {
  try {
    const users = await User.find({}, 'username gamesPlayed wins draws')
      .sort({ wins: -1, gamesPlayed: -1, username: 1 });

    return res.json({ ok: true, users });
  } catch (error) {
    return res.status(500).json({ ok: false, message: 'Error obtenint rànquing' });
  }
}

function getState(req, res) {
  const { roomId } = req.params;
  const state = roomService.getRoomState(roomId);

  if (!state) {
    return res.status(404).json({ ok: false, message: 'Sala no trobada' });
  }

  return res.json({ ok: true, state });
}

async function postMove(req, res) {
  const { roomId } = req.params;
  const { playerId, row, col } = req.body;

  if (playerId === undefined || row === undefined || col === undefined) {
    return res.status(400).json({ ok: false, message: 'Falten paràmetres' });
  }

  const result = await roomService.makeMove(
    roomId,
    playerId,
    Number(row),
    Number(col)
  );

  if (!result.ok) {
    // 409 Conflict — col·lisió detectada: casella ocupada simultàniament
    const statusCode = result.message === 'Casella ja ocupada per un altre jugador' ? 409 : 400;
    return res.status(statusCode).json(result);
  }

  return res.json(result);
}

function postReady(req, res) {
  const { roomId } = req.params;
  const { playerId } = req.body;

  const result = roomService.setPlayerReady(roomId, playerId);

  if (!result.ok) {
    return res.status(400).json(result);
  }

  return res.json(result);
}

function postReset(req, res) {
  const { roomId } = req.params;

  const result = roomService.resetRoom(roomId);

  if (!result.ok) {
    return res.status(400).json(result);
  }

  return res.json(result);
}

module.exports = {
  showLobby,
  showGame,
  showRanking,
  getRanking,
  getState,
  postMove,
  postReady,
  postReset
};