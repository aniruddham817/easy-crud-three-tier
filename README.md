# Easy CRUD — Three-Tier Application with Docker Compose

A three-tier CRUD application — frontend, Node.js API, and MySQL — containerized with Docker Compose using **isolated bridge networks** and a **persistent named volume**, deployed on **Ubuntu 22.04**.

> This project is from my own resume: the original build used **React (frontend) + Node.js (backend) + MySQL (database)**, containerized with Docker Compose with isolated networks and persistent volumes, and deployed on Ubuntu 22.04. This repository keeps the same architecture and deployment model, with a lightweight static frontend served by nginx so the whole stack runs with zero build steps.

**Author:** [Aniruddha Mule](https://github.com/aniruddham817) · [Portfolio](https://aniruddha.online) · [Blog](https://devopswithaniruddha.hashnode.dev/)

---

## Screenshots

![Easy CRUD running locally: frontend connected to the Node.js API](docs/screenshots/crud-app.png)

*Easy CRUD running locally: frontend connected to the Node.js API.*

![Items added through the API shown in the frontend list](docs/screenshots/crud-added-items.png)

*Items added through the API shown in the frontend list.*

![Live backend health and items responses after creating items](docs/screenshots/api-status.png)

*Live backend health and items responses after creating items.*

![Three-tier Docker architecture with isolated networks and persistent volume](docs/screenshots/architecture.png)

*Three-tier Docker architecture with isolated networks and persistent volume.*

## Architecture

```mermaid
flowchart LR
    user["User / Browser"]

    subgraph appnet["app-net (bridge)"]
        frontend["Frontend<br/>nginx · static HTML/CSS/JS<br/>:8080 → :80"]
        backend["Backend API<br/>Node.js http server<br/>:3000"]
    end

    subgraph dbnet["db-net (bridge)"]
        db[("MySQL 8.0<br/>no published port")]
    end

    volume[("Named volume<br/>easy-crud-mysql-data")]

    user -->|"HTTP"| frontend
    frontend -->|"proxy /api/*"| backend
    backend -->|"mysql2 · env-based config"| db
    db --- volume
```

**Network isolation is the point:** the frontend and backend share `app-net`; the backend and database share `db-net`. The frontend has no route to MySQL, and MySQL publishes no host port at all — only the backend can reach it. The backend is the only service attached to both networks.

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Static HTML/CSS/JavaScript served by nginx (original project: React) |
| Backend | Node.js 20 — plain `http` server, no web framework |
| Database | MySQL 8.0 via the `mysql2` driver |
| Containers | Docker + Docker Compose |
| Networking | Two isolated bridge networks (`app-net`, `db-net`) |
| Storage | Named Docker volume for MySQL data |
| Deployment target | Ubuntu 22.04 |

## How It Works

1. The browser loads the static frontend from **nginx** and calls relative `/api/...` paths.
2. **nginx reverse-proxies** `/api/` and `/health` to the backend over `app-net`, so the browser never needs the backend's address and there are no CORS workarounds in normal use.
3. The **Node.js API** (plain `http`, no framework) validates input and performs CRUD against MySQL using configuration read entirely from environment variables (`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`).
4. **MySQL** stores data in the named volume `easy-crud-mysql-data`, so data survives `docker compose down` and container recreation.
5. **Healthchecks + `depends_on: condition: service_healthy`** enforce start order: database first, then backend, then frontend.
6. If MySQL is unreachable (for example, running the API alone), the backend falls back to an **in-memory store** so the endpoints still work for a quick test — and `/health` reports `"storage": "memory"` so the fallback is never silent.

### API

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Service status and active storage (`mysql` or `memory`) |
| `GET` | `/api/items` | List all items |
| `POST` | `/api/items` | Create an item — `{ "name": "...", "description": "..." }` |
| `GET` | `/api/items/:id` | Get one item |
| `PUT` | `/api/items/:id` | Update an item |
| `DELETE` | `/api/items/:id` | Delete an item |

## Project Structure

```
easy-crud-three-tier/
├── docker-compose.yml        # 3 services, 2 bridge networks, 1 named volume
├── .env.example              # copy to .env and change the passwords
├── frontend/
│   ├── Dockerfile            # nginx:alpine
│   ├── nginx.conf            # static hosting + /api reverse proxy
│   ├── index.html
│   ├── styles.css
│   └── app.js
└── backend/
    ├── Dockerfile            # node:20-alpine, non-root user
    ├── package.json
    ├── server.js             # plain Node http CRUD API
    └── db.js                 # env-based MySQL config + in-memory fallback
```

## Setup & Deployment

### Prerequisites

- Docker Engine with the Compose plugin (`docker compose version`)

### Run locally

```bash
git clone https://github.com/aniruddham817/easy-crud-three-tier.git
cd easy-crud-three-tier

cp .env.example .env
# edit .env and change every password

docker compose up --build -d
docker compose ps
```

Then open:

- Frontend: http://localhost:8080
- API health: http://localhost:3000/health

Try the API directly:

```bash
curl http://localhost:3000/api/items
curl -X POST http://localhost:3000/api/items \
  -H 'Content-Type: application/json' \
  -d '{"name":"First item","description":"Created via curl"}'
```

### Stop / reset

```bash
docker compose down          # stop; data is kept in the named volume
docker compose down -v       # stop AND delete the volume (all data lost)
```

### Deploy on Ubuntu 22.04

```bash
# Install Docker (official convenience script)
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"   # log out and back in

git clone https://github.com/aniruddham817/easy-crud-three-tier.git
cd easy-crud-three-tier
cp .env.example .env              # set strong passwords
docker compose up --build -d
```

Open port `8080` in the firewall/security group if the UI should be reachable from outside. MySQL needs no firewall rule — it publishes no port.

### Run the backend without Docker (quick test)

```bash
cd backend
npm install
DB_HOST=127.0.0.1 DB_USER=easy_crud_user DB_PASSWORD=secret npm start
```

With no MySQL running, the API starts in in-memory mode and `/health` says so.

## Configuration

All configuration is environment-based; see [`.env.example`](.env.example). Key variables:

| Variable | Purpose |
|---|---|
| `FRONTEND_PORT` / `BACKEND_PORT` | Host ports for the UI and API |
| `MYSQL_ROOT_PASSWORD`, `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD` | MySQL container bootstrap |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Backend's database connection |

Real credentials belong only in `.env`, which is git-ignored.

## What I Learned

- **Network segmentation with Compose:** putting the database on its own bridge network — with no published port — is a simple, effective way to shrink the attack surface. Only the backend can talk to MySQL.
- **Persistent volumes vs. container lifecycle:** containers are disposable; data must live in a named volume. `docker compose down` is safe, `down -v` is the destructive one — knowing the difference matters.
- **Healthchecks beat sleeps:** `depends_on` alone only orders container *starts*. Waiting on `service_healthy` (MySQL ping, API `/health`) removes the classic "backend crashed because the database wasn't ready" race.
- **Environment-based config:** the same image runs locally, on an Ubuntu server, or in CI just by changing `.env` — no code changes, no secrets in git.
- **Reverse proxying with nginx:** serving the frontend and proxying `/api` from one origin keeps the browser simple and hides internal service names.
- **Graceful degradation:** an in-memory fallback (clearly reported on `/health`) makes the API demoable anywhere, while MySQL remains the real store in the Compose deployment.
