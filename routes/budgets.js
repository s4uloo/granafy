// ── budgets.js ───────────────────────────────────────────────
const router = require('express').Router();
const db = require('../db/database');
const { authMiddleware } = require('../middleware/auth');

router.use(authMiddleware);

// GET /api/budgets
router.get('/', (req, res) => {
  let row = db.prepare('SELECT * FROM budgets WHERE user_id = ?').get(req.userId);
  if (!row) {
    db.prepare('INSERT INTO budgets (user_id) VALUES (?)').run(req.userId);
    row = db.prepare('SELECT * FROM budgets WHERE user_id = ?').get(req.userId);
  }
  const { id, user_id, ...budgets } = row;
  res.json({ budgets });
});

// PUT /api/budgets
router.put('/', (req, res) => {
  const cats = ['alimentacao','transporte','moradia','saude','educacao','lazer','outros'];
  const sets = cats.map(c => `${c} = ?`).join(', ');
  const vals = cats.map(c => req.body[c] !== undefined ? Number(req.body[c]) : undefined);

  // Busca valores atuais para não sobrescrever os não enviados
  let row = db.prepare('SELECT * FROM budgets WHERE user_id = ?').get(req.userId);
  if (!row) {
    db.prepare('INSERT INTO budgets (user_id) VALUES (?)').run(req.userId);
    row = db.prepare('SELECT * FROM budgets WHERE user_id = ?').get(req.userId);
  }

  const finalVals = cats.map(c => req.body[c] !== undefined ? Number(req.body[c]) : row[c]);
  db.prepare(`UPDATE budgets SET ${sets} WHERE user_id = ?`).run(...finalVals, req.userId);

  const updated = db.prepare('SELECT * FROM budgets WHERE user_id = ?').get(req.userId);
  const { id, user_id, ...budgets } = updated;
  res.json({ budgets });
});

module.exports = router;