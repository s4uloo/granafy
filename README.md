# Granafy 💰

Aplicativo de finanças pessoais **em desenvolvimento**: registre transações e acompanhe saldo, receitas, despesas, orçamentos e metas do mês.

![Painel do Granafy](docs/preview.png)

🔗 **Demo:** https://granafy-s.netlify.app/

## Tecnologias

- **Front-end:** HTML, CSS e JavaScript (`public/`)
- **Back-end:** Node.js + Express
- **Autenticação:** JWT + bcrypt
- **Banco de dados:** SQLite (better-sqlite3)

## Funcionalidades

- Cadastro e login de usuário com senha criptografada
- CRUD de transações (receitas e despesas)
- Orçamentos por categoria
- Metas financeiras
- Resumo do mês: saldo, receitas e despesas

## Como rodar

```bash
npm install
cp .env.example .env   # defina um JWT_SECRET forte
npm start
```

Depois abra `http://localhost:3000`.

## Status

🚧 Em desenvolvimento — projeto pessoal de estudos, evoluindo em etapas.

---
Feito por [Saulo Oliveira Reis](https://github.com/s4uloo)
