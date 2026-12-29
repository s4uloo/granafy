const router = require('express').Router();
const db = require('../db/database');
const { authMiddleware } = require('../middleware/auth');

router.use(authMiddleware);

// GET /api/goals
router.get('/', (req, res) => {
  const rows = db.prepare('SELECT * FROM goals WHERE user_id = ? ORDER BY created_at DESC').all(req.userId);
  res.json({ goals: rows });
});

// POST /api/goals
router.post('/', (req, res) => {
  const { name, target, saved } = req.body;
  if (!name || !target) return res.status(400).json({ error: 'Nome e valor alvo são obrigatórios' });

  const id = `goal_${Date.now()}_${Math.random().toString(36).slice(2,6)}`;
  db.prepare('INSERT INTO goals (id, user_id, name, target, saved) VALUES (?,?,?,?,?)').run(
    id, req.userId, name.trim(), Number(target), Number(saved)||0
  );
  const goal = db.prepare('SELECT * FROM goals WHERE id = ?').get(id);
  res.status(201).json({ goal });
});

// PUT /api/goals/:id
router.put('/:id', (req, res) => {
  const { name, target, saved } = req.body;
  const result = db.prepare(`
    UPDATE goals SET
      name   = COALESCE(?, name),
      target = COALESCE(?, target),
      saved  = COALESCE(?, saved)
    WHERE id = ? AND user_id = ?
  `).run(name||null, target!==undefined?Number(target):null, saved!==undefined?Number(saved):null, req.params.id, req.userId);

  if (result.changes === 0) return res.status(404).json({ error: 'Meta não encontrada' });
  const goal = db.prepare('SELECT * FROM goals WHERE id = ?').get(req.params.id);
  res.json({ goal });
});

// DELETE /api/goals/:id
router.delete('/:id', (req, res) => {
  const result = db.prepare('DELETE FROM goals WHERE id = ? AND user_id = ?').run(req.params.id, req.userId);
  if (result.changes === 0) return res.status(404).json({ error: 'Meta não encontrada' });
  res.json({ ok: true });
});

module.exports = router;