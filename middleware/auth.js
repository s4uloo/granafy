const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET;

function authMiddleware(req, res, next) {
  const header = req.headers['authorization'];
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token não fornecido' });
  }

  const token = header.slice(7);
  try {
    const payload = jwt.verify(token, SECRET);
    req.userId = payload.userId;
    req.userName = payload.name;
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Token inválido ou expirado' });
  }
}

function signToken(userId, name, email) {
  const SECRET = process.env.JWT_SECRET;
  return jwt.sign({ userId, name, email }, SECRET, { expiresIn: '30d' });
}

module.exports = { authMiddleware, signToken };