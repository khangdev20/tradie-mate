# Tradie Mate

Tradie Mate is a multi-project workspace containing the mobile application and backend API.

## Project structure

- `tradie-mate-app`: React Native mobile app.
- `tradie-mate-api`: Fastify + TypeScript backend API.
- `tradie-mate-web`: Next.js web app.
- `tradie-mate-business`: Next.js Panel with its Business HTTP endpoints, Astro publishing, and background jobs.
- `docs`: Supporting documentation and implementation notes.

## Getting started

### All services (fixed ports)

Each service owns a fixed port so they never collide:

| Service            | Port | URL / command                          |
| ------------------ | ---- | -------------------------------------- |
| Backend API        | 3000 | http://localhost:3000 (`npm run dev:api`) |
| Web app            | 3001 | http://localhost:3001 (`npm run dev:web`) |
| Business Panel     | 4200 | http://localhost:4200 (`npm run dev:business`) |
| Mobile Metro       | 8081 | `npm run dev:mobile`                   |
| Redis              | 6379 | `redis-server`                         |

```bash
npm install
npm run dev          # API :3000 + Web :3001
npm run dev:business # Panel and Business HTTP at :4200 + Business worker
npm run dev:all      # every service above
npm run dev:mobile   # React Native Metro on :8081
```

The mobile app talks to the API at `API_URL` in `tradie-mate-app/.env`
(`http://127.0.0.1:3000` works on the iOS simulator; use `http://10.0.2.2:3000`
for the Android emulator).

### Mobile app

```bash
cd tradie-mate-app
npm install
npm run start
```

### Backend API

```bash
cd tradie-mate-api
npm install
npm run dev
```

## Notes

- Each subproject can keep its own local `.gitignore` for project-specific rules.
- Root `.gitignore` handles shared workspace-level exclusions.

