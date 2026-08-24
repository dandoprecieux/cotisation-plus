# Cotisation+ - Plateforme de collecte de fonds

[![Build Status](https://img.shields.io/badge/build-passing-brightgreen)](https://github.com/dandoprecieux/cotisation-plus)
[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

## 📋 Description

Cotisation+ est une plateforme de collecte de fonds pour associations et événements. Permet de créer des campagnes de collecte, suivre les contributions et gérer les paiements.

## 🎯 Fonctionnalités

- **Création de campagnes** : Organisation d'événements (mariages, baptêmes, dot, etc.)
- **Paiements sécurisés** : Intégration PawaPay pour paiements mobiles
- **Gestion des contributions** : Suivi des dons et des dons-partenaires
- **Authentification sécurisée** : Auth.js + Supabase Auth
- **Base de données cloud** : Cloudflare D1 (SQLite)

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Cloudflare Workers                      │
│                                                            │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐      │
│  │   API       │  │ tRPC        │  │  Webhooks   │      │
│  │   Routes    │  │ Endpooints  │  │  Handlers   │      │
│  └─────────────┘  └─────────────┘  └─────────────┘      │
│                                                           │
│  ┌─────────────────────────────────────────────────────┐  │
│  │              Cloudflare D1 (SQLite)                 │  │
│  │  Tables: users, collections, contributions,       │  │
│  │          payments, subscriptions, withdrawals   │  │
│  └─────────────────────────────────────────────────────┘  │
│                                                           │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐      │
│  │   KV Store  │  │   Alerts    │  │   Queues    │      │
│  │   (Session) │  │  (Email)    │  │  (Tasks)    │      │
│  └─────────────┘  └─────────────┘  └─────────────┘      │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                  Frontend (React + Vite)                    │
│                                                            │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐      │
│  │   Auth      │  │   Forms     │  │   Display   │      │
│  │  (Supabase) │  │  (shaddcn)  │  │   (Tarang)  │      │
│  └─────────────┘  └─────────────┘  └─────────────┘      │
└─────────────────────────────────────────────────────────────┘
```

## 🚀 Déploiement

### Prérequis

- Node.js 24+
- npm 11+
- Compte Cloudflare
- Compte GitHub

### Installation Cloudflare Workers

```bash
# 1. Installer Wrangler
npm install -g wrangler

# 2. Se connecter à Cloudflare
wrangler login

# 3. Configurer les secrets
wrangler secret put DATABASE_URL
wrangler secret put SUPABASE_SERVICE_ROLE_KEY
wrangler secret put JWT_SECRET
wrangler secret put OAUTH_CLIENT_SECRET

# 4. Déployer
wrangler deploy
```

### Configuration D1 (Base de données)

```bash
# 1. Créer une base de données
wrangler d1 create cotisation-plus

# 2. Appliquer les migrations
wrangler d1 migrations apply cotisation-plus --remote

# 3. Vérifier l'état
wrangler d1 migrations list cotisation-plus
```

## 🔧 Configuration

### Variables d'environnement

| Variable | Description | Exemple |
|----------|-------------|---------|
| `APP_ID` | Identifiant de l'application | `cotisation-plus` |
| `SUPABASE_URL` | URL du projet Supabase | `https://xxx.supabase.co` |
| `SUPABASE_ANON_KEY` | Clé publique Supabase | `eyJhb...` |
| `SUPABASE_SERVICE_ROLE_KEY` | Clé service (secrets) | `eyJhb...` |
| `DATABASE_URL` | Connexion base de données | `mysql://...` |
| `OAUTH_SERVER_URL` | Serveur OAuth Manus | `https://api.manus.space` |

### Secrets Cloudflare

Configurez ces secrets dans le dashboard Cloudflare ou via CLI :

```bash
wrangler secret put DATABASE_URL
wrangler secret put SUPABASE_SERVICE_ROLE_KEY
wrangler secret put JWT_SECRET
```

## 📁 Structure du projet

```
cotisation-plus/
├── client/                    # Frontend React
│   ├── src/
│   │   ├── components/       # Composants UI
│   │   ├── pages/            # Pages application
│   │   └── lib/              # Helpers
│   └── public/               # Assets statiques
├── server/                   # Backend Cloudflare Workers
│   ├── routes/               # Routes API
│   ├── services/             # Business logic
│   └── middleware/           # Middleware
├── d1_migrations/            # Migrations D1
├── drizzle/                  # Schéma base de données
├── api/                      # API Routes Vercel
├── server/_core/             # Code legacy Express
└── shared/                   # Code partagé
```

## 🌐 Endpoints API

### Authentication
- `POST /api/auth/signup` - Créer un compte
- `POST /api/auth/login` - Connexion
- `GET /api/auth/callback` - OAuth callback

### Collections
- `GET /api/collections` - Liste des campagnes
- `POST /api/collections` - Créer une campagne
- `GET /api/collections/:slug` - Détails d'une campagne

### Contributions
- `POST /api/contributions` - Ajouter une contribution
- `GET /api/contributions/:collectionId` - Liste des contributions

## 🧪 Tests

```bash
# All tests
npm test

# Watch mode
npm test -- --watch

# Coverage
npm test -- --coverage
```

## 📝 Documentation

- [Migration Guide](./MIGRATION.md)
- [Setup Guide](./SETUP.md)
- [API Reference](./API_REFERENCE.md)

## 🤝 Contributing

1. Fork le projet
2. Créez une branch `feature/nova-fonctionnalite`
3. Committez vos changements
4. Push vers la branche
5. Ouvrez une Pull Request

## 📄 License

MIT - Voir fichier [LICENSE](LICENSE) pour plus de détails.

---

**Déployé avec Cloudflare Workers ☁️ + Supabase Auth 🔐**
