const router = require('express').Router();
const bcrypt = require('bcryptjs');
const db = require('../db/database');
const { signToken, authMiddleware } = require('../middleware/auth');

// ── POST /api/auth/register ──────────────────────────────────
router.post('/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password)
      return res.status(400).json({ error: 'Preencha todos os campos' });

    if (password.length < 6)
      return res.status(400).json({ error: 'Senha deve ter no mínimo 6 caracteres' });

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase());
    if (existing)
      return res.status(409).json({ error: 'E-mail já cadastrado' });

    const hash = await bcrypt.hash(password, 10);
    const stmt = db.prepare('INSERT INTO users (name, email, password) VALUES (?, ?, ?)');
    const result = stmt.run(name.trim(), email.toLowerCase(), hash);

    // Cria orçamento padrão para o novo usuário
    db.prepare(`INSERT INTO budgets (user_id) VALUES (?)`).run(result.lastInsertRowid);

    const token = signToken(result.lastInsertRowid, name, email);
    res.status(201).json({
      token,
      user: { id: result.lastInsertRowid, name: name.trim(), email: email.toLowerCase() }
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Erro interno' });
  }
});

// ── POST /api/auth/login ─────────────────────────────────────
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password)
      return res.status(400).json({ error: 'Preencha e-mail e senha' });

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase());
    if (!user)
      return res.status(401).json({ error: 'E-mail não encontrado' });

    const ok = await bcrypt.compare(password, user.password);
    if (!ok)
      return res.status(401).json({ error: 'Senha incorreta' });

    const token = signToken(user.id, user.name, user.email);
    res.json({
      token,
      user: { id: user.id, name: user.name, email: user.email, avatar: user.avatar }
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Erro interno' });
  }
});

// ── GET /api/auth/me ─────────────────────────────────────────
router.get('/me', authMiddleware, (req, res) => {
  const user = db.prepare('SELECT id, name, email, avatar, created_at FROM users WHERE id = ?').get(req.userId);
  if (!user) return res.status(404).json({ error: 'Usuário não encontrado' });
  res.json({ user });
});

// ── PUT /api/auth/profile ────────────────────────────────────
router.put('/profile', authMiddleware, async (req, res) => {
  try {
    const { name, currentPassword, newPassword } = req.body;
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId);
    if (!user) return res.status(404).json({ error: 'Usuário não encontrado' });

    let updates = [];
    let params = [];

    if (name && name.trim()) {
      updates.push('name = ?'); params.push(name.trim());
    }

    if (newPassword) {
      if (!currentPassword) return res.status(400).json({ error: 'Informe a senha atual' });
      const ok = await bcrypt.compare(currentPassword, user.password);
      if (!ok) return res.status(401).json({ error: 'Senha atual incorreta' });
      if (newPassword.length < 6) return res.status(400).json({ error: 'Nova senha muito curta' });
      const hash = await bcrypt.hash(newPassword, 10);
      updates.push('password = ?'); params.push(hash);
    }

    if (!updates.length) return res.status(400).json({ error: 'Nada para atualizar' });

    params.push(req.userId);
    db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...params);

    const updated = db.prepare('SELECT id, name, email, avatar FROM users WHERE id = ?').get(req.userId);
    res.json({ user: updated });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Erro interno' });
  }
});

module.exports = router;