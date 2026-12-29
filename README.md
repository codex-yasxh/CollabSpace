# CollabSpace

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/codex-yasxh/CollabSpace)

CollabSpace is a real-time collaborative document editor modeled after Google Docs. It combines conflict-free CRDT synchronization (Yjs + Tiptap) with a monochrome interface where color is reserved strictly for human collaborators—their avatars, selection highlights, and live named carets—backed by server-enforced role-based access control and debounced PostgreSQL persistence.

- **Live Deployment:** https://collabspace-production-f8af0dfb.up.railway.app
- **Health Check:** `GET https://collabspace-production-f8af0dfb.up.railway.app/api/health` -> `{"ok":true}`

---

## Product Demonstration

- **Live Multi-User Session Recording (Split-View: Owner + Editor + Viewer RBAC):** [collabspace-live-demo.mp4](./docs/assets/videos/collabspace-live-demo.mp4)

| Real-Time CRDT Editing & Live Presence | Viewer Read-Only Enforcement |
| :---: | :---: |
| ![Collaborative editing with live Bob caret](./docs/assets/screenshots/collaborative-editing.png) | ![Viewer read-only mode with live collaborator caret](./docs/assets/screenshots/viewer-readonly.png) |

| Share & RBAC Management Dialog | Document Workspace Dashboard |
| :---: | :---: |
| ![Share dialog showing Owner, Editor, Viewer, and Link Access](./docs/assets/screenshots/share-dialog-rbac.png) | ![CollabSpace documents dashboard](./docs/assets/screenshots/dashboard.png) |

---

## Core Features

- **Conflict-Free Collaborative Editing:** Concurrent edits synchronize over authenticated WebSockets (`/collab/:documentId`) using `y-protocols/sync` and Tiptap's `@tiptap/extension-collaboration`, converging without locking or manual refresh.
- **Live Presence & Named Carets:** User colors are deterministically derived from `userId` across a 7-color high-contrast palette in [presence.ts](./client/src/lib/presence.ts). Remote carets render a live name flag (`2.5s` idle fade, `150ms` transition), `20%` alpha selection highlights, and disconnect cleanup via `removeAwarenessStates`.
- **Server-Enforced Role-Based Access Control (`OWNER`, `EDITOR`, `VIEWER`):**
  - HTTP routes resolve effective permissions via [resolveRole.ts](./server/src/modules/access/resolveRole.ts) across explicit `document_members` rows and link-sharing settings (`NONE`, `VIEWER`, `EDITOR`).
  - WebSocket message handling in [protocol.ts](./server/src/modules/collaboration/protocol.ts) inspects `conn.role === "VIEWER"` and silently drops any non-`SyncStep1` sync update packets before they mutate `room.doc` or trigger persistence.
  - Role changes or access revocations call `rooms.closeAllConnections(docId)`, evicting active sockets with close code `4403` (`Access changed`) so clients reconnect under updated permissions.
- **Debounced Persistence & Custom Save-Status Protocol:** Active rooms flush binary Yjs state (`content_state bytea`) to PostgreSQL on a `2s` idle debounce (`10s` max wait) and immediately when the last connection leaves. A custom `MSG_SAVE` (`4`) protocol frame synchronizes header status (`Connecting` -> `Saving` -> `Saved HH:MM` / `Offline`).
- **Authentication & Guest Sessions:** Supports email/password accounts (`bcryptjs` + `httpOnly` JWT cookies) and real-session guest login for frictionless link-shared collaboration.

---

## Technology Stack

| Layer | Technologies | Responsibility |
| :--- | :--- | :--- |
| **Frontend (`client/`)** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Radix UI, Tiptap v3, Yjs, `y-websocket`, self-hosted `Hanken Grotesk` & `Source Serif 4` | Document workspace, rich-text CRDT editor, presence carets, share dialog, save-status indicator |
| **Backend (`server/`)** | Node.js 22, Express 5, TypeScript, `ws`, Yjs / `y-protocols`, `jsonwebtoken`, `bcryptjs`, `zod`, `pg` | REST API, WebSocket upgrade auth/origin checks, in-memory `RoomManager`, Yjs sync + RBAC filter, PostgreSQL persistence |
| **Database** | PostgreSQL 16 (Docker Compose locally; managed Postgres on Railway/Render) | `users`, `documents` (`content_state bytea`), and `document_members` |

---

## Architecture

```mermaid
flowchart TD
    subgraph Clients["Browser Clients"]
        C1["Owner / Editor<br/>Tiptap + y-websocket"]
        C2["Viewer<br/>Read-only Tiptap"]
    end

    subgraph Proxy["Vite Dev Server (:5173) / Static Host"]
        Vite["HTTP (/api) & WebSocket (/collab)"]
    end

    subgraph Server["Express & Collaboration Server (:3001)"]
        HTTP["REST API<br/>Auth, Documents, Members"]
        WSS["WebSocket Upgrade (/collab/:id)<br/>Origin, JWT Cookie, resolveRole"]
        RM["RoomManager<br/>Registry & Early-Message Buffer"]

        subgraph Room["Document Room (room.ts)"]
            YDoc["Y.Doc (CRDT)<br/>Fragment: 'default'"]
            Awareness["Awareness Protocol<br/>Carets & Selections"]
            Filter["Viewer Write Filter<br/>Drops non-SyncStep1 packets"]
            Persist["Debounced Flush<br/>2s idle / 10s max + flush on empty"]
        end
    end

    PG[("PostgreSQL 16<br/>users, documents, document_members")]

    C1 <-->|HTTP / WS| Vite
    C2 <-->|HTTP / WS| Vite
    Vite <-->|/api| HTTP
    Vite <-->|/collab| WSS

    HTTP -->|Queries & Metadata| PG
    WSS -->|Authenticated Conn| RM
    RM --> Room
    Room --> YDoc
    Room --> Awareness
    Room --> Filter
    Room --> Persist
    Persist -->|content_state bytea| PG
```

---

## Project Structure

```text
CollabSpace/
├── client/
│   ├── src/
│   │   ├── components/      # ShareDialog, EditorToolbar, DocumentTitleInput, StatusIndicator, UI primitives
│   │   ├── context/         # AuthContext (session, login, guestLogin, logout)
│   │   ├── hooks/           # useCollabSession, useActiveCollaborators, useSaveStatus
│   │   ├── lib/             # presence.ts (deterministic colors), caret.ts, urlUtils.ts
│   │   └── pages/           # DocumentPage, DashboardPage, LoginPage, RegisterPage
│   └── vite.config.ts       # Proxies /api and /collab (ws) to :3001 in dev
├── server/
│   ├── src/
│   │   ├── database/        # db.ts, migrate.ts, seed.ts, SQL migrations
│   │   └── modules/
│   │       ├── access/      # resolveRole.ts (OWNER/EDITOR/VIEWER + link_access)
│   │       ├── auth/        # JWT cookie auth + guest sessions
│   │       ├── documents/   # documentRouter.ts, memberRouter.ts
│   │       └── collaboration/ # wsServer.ts, roomManager.ts, room.ts, protocol.ts
│   └── .env.example
├── docs/assets/             # Genuine screenshots and live split-view MP4 demo
├── design/                  # DESIGN.md token specification and reference captures
├── docker-compose.yml       # Local PostgreSQL 16 service
├── railway.json / render.yaml
└── package.json             # npm workspaces root scripts
```

---

## Technical Implementation

- **Race-Free Room Loading (`roomManager.ts`):** If a WebSocket client sends `SyncStep1` or awareness packets while `Room.load(docId)` is still reading `content_state` from PostgreSQL, `RoomManager` buffers incoming frames per connection and replays them once the room finishes hydrating, avoiding dropped initial sync handshakes.
- **Monotonic Version Tracking During Async Flush (`room.ts`):** Each Yjs update increments `room.currentVersion`. When an async PostgreSQL `UPDATE documents SET content_state = $1` starts, it snapshots `flushingVersion = room.currentVersion`. If edits arrive while the SQL write is in flight (`room.currentVersion !== flushingVersion`), the room sets `flushQueued` and schedules an immediate follow-up flush instead of marking the document clean prematurely.
- **WebSocket RBAC Enforcement (`protocol.ts`):** Client-side `editor.setEditable(false)` is purely UX; security is enforced on the server by reading the Yjs sync sub-message type (`SyncStep1 = 0`, `SyncStep2 = 1`, `Update = 2`) and rejecting mutations from `VIEWER` connections at the binary protocol boundary.
- **Single-Node Scope:** Active `Y.Doc` rooms reside in single-process Node.js memory. Multi-instance horizontal scaling would require a pub/sub adapter (e.g., Redis) for cross-node Yjs updates and awareness broadcasts.

---

## Getting Started

### Prerequisites

- **Docker Desktop** (Compose v2)
- **Node.js** `22.x` and **npm** `10+`

### 1. Start PostgreSQL & Configure Environment

```bash
docker compose up -d
cp server/.env.example server/.env
# Windows PowerShell: Copy-Item server/.env.example server/.env
```

### 2. Install, Migrate, and Seed Demo Data

```bash
npm install
npm run migrate
npm run seed
```

`npm run seed` idempotently provisions three accounts and a sample document (*"CollabSpace Product Specification"*):

| User | Email | Password | Role on Demo Document |
| :--- | :--- | :--- | :--- |
| Alice | `alice@example.com` | `demo-password-1` | `OWNER` |
| Bob | `bob@example.com` | `demo-password-1` | `EDITOR` |
| Charlie | `charlie@example.com` | `demo-password-1` | `VIEWER` |

### 3. Run Development Servers

```bash
npm run dev
```

Open `http://localhost:5173` in two separate browser sessions (for example, a normal window and an Incognito window) to test concurrent editing and role enforcement.

### 4. Tests, Typecheck, and Lint

Server integration tests run against an isolated `collabspace_test` database configured in [server/vitest.config.ts](./server/vitest.config.ts):

```bash
# Create and migrate the isolated test database once
docker exec collabspace-postgres psql -U collabspace -c "CREATE DATABASE collabspace_test;"
DATABASE_URL=postgresql://collabspace:collabspace_dev@localhost:5432/collabspace_test npm run migrate
# Windows PowerShell:
# $env:DATABASE_URL="postgresql://collabspace:collabspace_dev@localhost:5432/collabspace_test"; npm run migrate

# Run full verification
npm test
npm run typecheck
npm run lint
npm run build
```

---

## Environment Variables

Defined in [server/.env.example](./server/.env.example):

| Variable | Required | Default | Purpose |
| :--- | :--- | :--- | :--- |
| `PORT` | No | `3001` | Express and WebSocket server port |
| `NODE_ENV` | No | `development` | Runtime mode (`development` / `production` / `test`) |
| `CLIENT_ORIGIN` | Yes | `http://localhost:5173` | Primary allowed frontend origin |
| `ALLOWED_ORIGINS` | No | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated CORS and WebSocket origin allowlist |
| `DATABASE_URL` | Yes | `postgresql://collabspace:collabspace_dev@localhost:5432/collabspace` | PostgreSQL connection string |
| `JWT_SECRET` | Yes | — | HMAC signing secret for `httpOnly` auth cookies (minimum 32 characters) |

---

## Engineering Challenges & Decisions

1. **Preventing Lost Edits During In-Flight DB Flushes:** Debouncing alone introduces a subtle race: if User A edits the document while a previous `2s` debounced PostgreSQL write is mid-flight, clearing `dirty = false` after the write finishes drops the newer edit if the server restarts before the next timer. Tracking `currentVersion` across the async `UPDATE` ensures any concurrent mutation re-triggers a flush immediately.
2. **Preventing Content Flash or Duplication on Tiptap Mount:** Passing initial `content` to `useEditor` alongside `@tiptap/extension-collaboration` causes Tiptap to merge initial prose with the incoming Yjs state on every mount. Leaving `content` unset and letting `y-websocket` hydrate the `'default'` `Y.XmlFragment` from `Room.load()` keeps state strictly single-source-of-truth.
3. **Live Permission Revocation Without Stale Sockets:** Rest-API role checks only protect future requests. Calling `rooms.closeAllConnections(docId)` on membership or `link_access` mutations forces active WebSocket clients to re-run the upgrade handshake (`resolveRole`), immediately enforcing downgrades from `EDITOR` to `VIEWER` or `NONE`.

---

## Future Improvements

- Add Redis-backed pub/sub room synchronization to support multi-instance horizontal scaling beyond a single Node.js process.
- Persist document title edits through a shared metadata channel or Yjs map so title renames propagate live to active collaborators without a page reload.
- Add document version history snapshots and restore points built on top of `content_state` checkpoints.
