# Mariam

Gestion des menus pour la restauration universitaire.

[![Delivery](https://img.shields.io/github/actions/workflow/status/Tezay/mariam/delivery.yml?branch=main&label=delivery)](https://github.com/Tezay/mariam/actions/workflows/delivery.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/Tezay/mariam/badge)](https://scorecard.dev/viewer/?uri=github.com/Tezay/mariam)
[![Release](https://img.shields.io/github/v/release/Tezay/mariam?include_prereleases)](https://github.com/Tezay/mariam/releases)
[![License](https://img.shields.io/badge/license-Source%20Available-blue)](LICENSE.md)
[![mariam.app](https://img.shields.io/badge/mariam.app-informational)](https://mariam.app)

[English](README.md) | **Français**

[![Tableau de bord Mariam](docs/assets/dashboard.webp)](https://mariam.app)

## Présentation

Mariam permet aux équipes de restauration de préparer et de publier les menus du jour, et aux
étudiants de les consulter sur leur téléphone ou sur les écrans du restaurant, sans compte.

L'application est multi-tenant : une organisation détient autant de sites qu'elle veut, chacun avec
son tableau de bord, sa page publique et ses données. Les superviseurs disposent d'un tableau de
bord distinct couvrant tous les sites dont ils ont la charge. Les mêmes vues d'analyse servent les
deux rôles, avec un périmètre résolu par le rôle.

## Fonctionnalités

**Pour les gestionnaires**

- Calendrier unifié, vues jour, semaine, mois et année
- Catalogue de plats avec images, labels alimentaires, certifications et statistiques d'usage
- Import et export CSV, aller-retour fidèle
- Publication en un clic, par jour ou par semaine
- Actualités, fermetures exceptionnelles et mot du chef
- Alertes en temps réel, résumé hebdomadaire par e-mail, préférences par utilisateur

**Pour les étudiants**

- Menu pensé pour le mobile, sans compte
- Mode plein écran pour les écrans du restaurant
- Labels alimentaires et certifications officielles sur chaque plat
- Vote de satisfaction à trois niveaux, anonyme et résistant à la fraude

**Pour les superviseurs**

- Vue d'ensemble multi-sites : publication, fréquentation, satisfaction, classement des sites
- Détail par site sur les mêmes vues
- Catalogue de plats, comptes et journal d'audit à l'échelle de l'organisation

## Stack

| Couche | Technologies |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind, shadcn/ui, Recharts, TanStack Query |
| Backend | Flask 3, flask-smorest, SQLAlchemy 2, Alembic, Gunicorn |
| Données | PostgreSQL 17, Redis 8, stockage objet compatible S3 |
| Infrastructure | Docker Compose, Nginx, GitHub Actions |

## Démarrage rapide

```bash
git clone https://github.com/Tezay/mariam
cd mariam
mkdir -p certs && mkcert -install && mkcert -key-file certs/dev-key.pem -cert-file certs/dev.pem localhost
docker compose up -d --build
make db-upgrade   # le serveur de développement n'applique pas les migrations au démarrage
make db-demo      # facultatif : un site de démonstration, son administrateur et une semaine de menus
```

Frontend sur `https://localhost:5173`, API sur `http://localhost:5000`, OpenAPI sur `/v1/docs`.
Voir [docs/INSTALL.md](docs/INSTALL.md) pour la production.

## Documentation

| Public | Pour commencer |
|---|---|
| Intégrer l'API (intranet, portail, bot) | [docs/INTEGRATING.md](docs/INTEGRATING.md), puis [docs/API.md](docs/API.md) |
| Faire tourner une instance, usage non commercial seulement ([licence](LICENSE.md)) | [docs/INSTALL.md](docs/INSTALL.md), puis [docs/OPERATIONS.md](docs/OPERATIONS.md) |
| Contribuer | [CONTRIBUTING.md](CONTRIBUTING.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/TESTING.md](docs/TESTING.md) |

Tous les documents : [docs/](docs/README.md). Ainsi que [SECURITY.md](SECURITY.md) pour signaler une vulnérabilité,
et [CHANGELOG.md](CHANGELOG.md) pour l'historique des versions.

## Organisation du dépôt

```
client/   Frontend React
server/   Backend Flask, migrations, tests
deploy/   Compose de production, Nginx, scripts
docs/     Documentation technique
```

## Licence

Code source consultable, mais pas open source. [LICENSE.md](LICENSE.md) accorde l'usage non
commercial, tel qu'il le définit. L'usage commercial, y compris par tout restaurant ou service de
restauration, demande un accord : écrire à contact@mariam.app. Utiliser le service hébergé ou son
API ne relève pas de cette licence : voir les [conditions d'utilisation](docs/INTEGRATING.md#terms-of-use).
