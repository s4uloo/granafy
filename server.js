const express = require('express');
const cors = require('cors');
const path = require('path');

const authRoutes = require('./routes/auth');
const txRoutes = require('./routes/transactions');
const budgetRoutes = require('./routes/budgets');
const goalRoutes = require('./routes/goals');

const app = express();
const PORT = process.env.PORT || 3001;

// ── Middlewares ──────────────────────────────────────────────
app.use(cors({
  origin: '*', // em produção coloque seu domínio: 'https://granafy.netlify.app'
  methods: ['GET','POST','PUT','DELETE'],
  allowedHeaders: ['Content-Type','Authorization']
}));
app.use(express.json());

// Serve o frontend estático (index.html)
app.use(express.static(path.join(__dirname, 'public')));

// ── Rotas da API ─────────────────────────────────────────────
app.use('/api/auth',         authRoutes);
app.use('/api/transactions', txRoutes);
app.use('/api/budgets',      budgetRoutes);
app.use('/api/goals',        goalRoutes);

// Health check
app.get('/api/health', (_req, res) => res.json({ ok: true, time: new Date() }));

// Fallback → serve o frontend para qualquer rota não-API
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`✅ Granafy backend rodando em http://localhost:${PORT}`);
});