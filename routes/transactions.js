const router = require('express').Router();
const db = require('../db/database');
const { authMiddleware } = require('../middleware/auth');

// Todas as rotas precisam de auth
router.use(authMiddleware);

// ── GET /api/transactions ────────────────────────────────────
router.get('/', (req, res) => {
  const { month, year, category, type } = req.query;

  let query = 'SELECT * FROM transactions WHERE user_id = ?';
  const params = [req.userId];

  if (month && year) {
    const m = String(month).padStart(2, '0');
    query += ` AND strftime('%m', date) = ? AND strftime('%Y', date) = ?`;
    params.push(m, String(year));
  }
  if (category) { query += ' AND category = ?'; params.push(category); }
  if (type)     { query += ' AND type = ?';     params.push(type); }

  query += ' ORDER BY date DESC, created_at DESC';

  const rows = db.prepare(query).all(...params);
  res.json({ transactions: rows });
});

// ── POST /api/transactions ───────────────────────────────────
router.post('/', (req, res) => {
  const { id, description, amount, type, date, category } = req.body;

  if (!description || amount === undefined || !type || !date)
    return res.status(400).json({ error: 'Campos obrigatórios faltando' });

  if (!['income','expense'].includes(type))
    return res.status(400).json({ error: 'Tipo inválido' });

  const txId = id || `tx_${Date.now()}_${Math.random().toString(36).slice(2,8)}`;

  db.prepare(`
    INSERT INTO transactions (id, user_id, description, amount, type, date, category)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(txId, req.userId, description.trim(), Number(amount), type, date, category || 'outros');

  const tx = db.prepare('SELECT * FROM transactions WHERE id = ?').get(txId);
  res.status(201).json({ transaction: tx });
});

// ── POST /api/transactions/batch ─────────────────────────────
// Importação em lote (CSV)
router.post('/batch', (req, res) => {
  const { transactions } = req.body;
  if (!Array.isArray(transactions) || !transactions.length)
    return res.status(400).json({ error: 'Lista vazia' });

  const insert = db.prepare(`
    INSERT OR IGNORE INTO transactions (id, user_id, description, amount, type, date, category)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertMany = db.transaction((txs) => {
    let count = 0;
    for (const t of txs) {
      if (!t.description || t.amount === undefined || !t.type || !t.date) continue;
      const txId = t.id || `tx_${Date.now()}_${Math.random().toString(36).slice(2,8)}`;
      insert.run(txId, req.userId, t.description.trim(), Number(t.amount), t.type, t.date, t.category || 'outros');
      count++;
    }
    return count;
  });

  const count = insertMany(transactions);
  res.status(201).json({ imported: count });
});

// ── DELETE /api/transactions/:id ─────────────────────────────
router.delete('/:id', (req, res) => {
  const result = db.prepare(
    'DELETE FROM transactions WHERE id = ? AND user_id = ?'
  ).run(req.params.id, req.userId);

  if (result.changes === 0)
    return res.status(404).json({ error: 'Transação não encontrada' });

  res.json({ ok: true });
});

// ── PUT /api/transactions/:id ────────────────────────────────
router.put('/:id', (req, res) => {
  const { description, amount, type, date, category } = req.body;

  const result = db.prepare(`
    UPDATE transactions
    SET description = COALESCE(?, description),
        amount      = COALESCE(?, amount),
        type        = COALESCE(?, type),
        date        = COALESCE(?, date),
        category    = COALESCE(?, category)
    WHERE id = ? AND user_id = ?
  `).run(description, amount !== undefined ? Number(amount) : null, type, date, category, req.params.id, req.userId);

  if (result.changes === 0)
    return res.status(404).json({ error: 'Transação não encontrada' });

  const tx = db.prepare('SELECT * FROM transactions WHERE id = ?').get(req.params.id);
  res.json({ transaction: tx });
});

module.exports = router;