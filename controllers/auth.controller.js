const User = require('../models/User');

async function showLogin(req, res) {
  res.render('login');
}

async function loginUser(req, res) {
  try {
    const { username } = req.body;

    if (!username || username.trim() === '') {
      return res.render('login', { error: 'Has d\'introduir un nom d\'usuari' });
    }

    const cleanUsername = username.trim();

    let user = await User.findOne({ username: cleanUsername });

    if (!user) {
      user = new User({ username: cleanUsername });
      await user.save();
    }

    return res.redirect(`/game/lobby?username=${encodeURIComponent(cleanUsername)}`);
  } catch (error) {
    console.error('Error en loginUser:', error.message);
    return res.render('login', { error: 'Error intern al fer login' });
  }
}

module.exports = {
  showLogin,
  loginUser
};