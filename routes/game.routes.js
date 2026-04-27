const express = require('express');
const router = express.Router();
const gameController = require('../controllers/game.controller');
const roomService = require('../services/room.service');

// Middleware: actualitza lastSeen del jugador en cada petició a l'API
router.use('/api/:endpoint/:roomId', (req, res, next) => {
  const { roomId } = req.params;
  const playerId = req.body?.playerId || req.query?.playerId;
  if (roomId && playerId) {
    roomService.touchPlayer(roomId, playerId);
  }
  next();
});

router.get('/lobby', gameController.showLobby);
router.get('/play', gameController.showGame);
router.get('/ranking', gameController.showRanking);

router.get('/api/ranking', gameController.getRanking);
router.get('/api/state/:roomId', gameController.getState);
router.post('/api/move/:roomId', gameController.postMove);
router.post('/api/ready/:roomId', gameController.postReady);
router.post('/api/reset/:roomId', gameController.postReset);

module.exports = router;