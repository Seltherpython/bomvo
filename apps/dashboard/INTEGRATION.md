# Bomvo dashboard — live backend integration

This document describes **what the dashboard expects from a live Bomvo backend**. It is the
frontend's own contract: the machine-readable source of truth is
[`src/providers/live/contracts.ts`](src/providers/live/contracts.ts) and the transport logic lives
in [`src/providers/LiveBomvoProvider.ts`](src/providers/LiveBomvoProvider.ts).

> No Bomvo backend is part of this repository and no endpoint is hardcoded anywhere in the UI.
> The integrator supplies the URLs in **Settings → Backend connection** (persisted in
> `localStorage` under `bomvo.dashboard.settings.v1`). If the backend you are wiring up already
> has a different shape, change the `parse*` functions in `contracts.ts` — that is the only
> place that needs to know.

## Summary

| Piece | Transport | Purpose |
| --- | --- | --- |
| Snapshot | `GET <snapshotUrl>` (HTTP) | Full universe state, fetched once per connect |
| Events | `<eventsUrl>` (WebSocket) | Append-only stream of activity events, optional entity upserts |
| Replay | `GET <replayUrl>` (HTTP, optional) | Events missed during a reconnect, by sequence number |

Authentication: if **Bearer token** is set, every HTTP request (snapshot, replay) carries
`Authorization: Bearer <token>`. WebSocket authentication is not implemented by the dashboard —
put the socket behind the same origin/auth proxy your backend already uses, or extend
`LiveBomvoProvider.openSocket()`.

All timestamps are **epoch milliseconds**. All timestamps and IDs are opaque strings/numbers
to the dashboard; nothing is inferred from their format.

## 1. Snapshot — `GET snapshotUrl`

Response headers: `Content-Type: application/json`. Body:

```jsonc
{
  "generatedAt": 1730000000000,      // optional, epoch ms
  "lastSeq": 18422,                  // optional, highest sequence number included in events
  "projects":   [ /* Project */ ],
  "sessions":   [ /* Session */ ],
  "tasks":      [ /* Task */ ],
  "fileChanges":[ /* FileChange */ ],
  "toolActivity":[ /* ToolActivity */ ],
  "events":     [ /* ActivityEvent */ ]   // oldest first, seq ascending
}
```

Every array is optional (missing → `[]`). Entity shapes (see `src/types/domain.ts`):

```ts
interface Project {
  id: string; name: string;
  description?: string;
  color?: string;            // hex accent colour, default '#ffb454'
  repository?: string; language?: string;
}

interface Session {
  id: string; projectId: string; name: string;
  agentName?: string;        // default 'Unknown agent'
  agentModel?: string;
  status?: 'active' | 'idle' | 'completed' | 'disconnected'; // default 'idle'
  startedAt: number;         // required
  endedAt?: number; lastEventAt?: number;
  inventory?: { files: number; directories?: number }; // sizes the island's land mass
  summary?: string;          // agent/provider-written summary, shown verbatim
}

interface Task {
  id: string; sessionId: string; projectId: string; title: string;
  description?: string;
  status?: 'planned' | 'working' | 'completed' | 'failed'; // default 'planned'
  size?: 'small' | 'large';  // small → house, large → office; default 'small'
  startedAt?: number; completedAt?: number;
  summary?: string;
  progress?: number;         // 0..1 hint, only shown while working
  errors?: Array<{ id?: string; at: number; message: string; detail?: string }>;
}

interface FileChange {
  id?: string;               // default `fch-<path>-<at>`
  sessionId: string; projectId?: string; taskId?: string;
  path: string;
  kind?: 'created' | 'modified' | 'deleted'; // default 'modified'
  at: number; insertions?: number; deletions?: number;
}

interface ToolActivity {
  id: string; sessionId: string; projectId?: string; taskId?: string;
  at: number;
  kind?: 'command' | 'tool' | 'edit' | 'search' | 'read' | 'test'; // default 'tool'
  label: string;             // the command line or tool name, shown verbatim
  detail?: string; exitCode?: number;
}

interface ActivityEvent {
  id?: string;               // default `evt-<seq>`
  seq: number;               // required, monotonic, gap-free per backend
  at: number;                // required
  type: ActivityType;        // see below
  projectId?: string; sessionId?: string; taskId?: string;
  message?: string;
  meta?: Record<string, string | number | boolean | null>;
}
```

`ActivityType` is one of: `session_started`, `session_ended`, `session_disconnected`,
`session_reconnected`, `task_planned`, `task_started`, `progress`, `file_created`,
`file_modified`, `file_deleted`, `tool_activity`, `error`, `task_completed`, `task_failed`.

Validation is **lenient by design**: unknown optional fields are dropped, unknown enum values
fall back to the defaults listed above, required fields that are missing or malformed make the
whole snapshot fail with a `ContractError` that names the exact path (for example
`sessions[2]: expected startedAt to be a number`). The dashboard then shows an error card — it
never guesses.

### Which `meta` keys the dashboard understands

| Event type | `meta` keys used |
| --- | --- |
| `task_completed`, `task_failed` | `summary` (string) → task summary |
| `progress` | `progress` (number 0..1) → task progress bar |
| `error` | `detail` (string) → error detail shown under the message |
| `file_created`, `file_modified`, `file_deleted` | `path` (string, **required** to derive a file change), `insertions`, `deletions` (numbers) |

Other keys are kept and ignored. Nothing else about a task is ever derived from events:
file contents, diffs, commands and reasoning are only shown when the backend reports them
explicitly (as `FileChange`, `ToolActivity` or `Task.summary`).

## 2. Events — WebSocket `eventsUrl`

One JSON text message per frame. Three shapes are accepted:

```jsonc
// 2a. a single event
{ "id": "evt-18423", "seq": 18423, "at": 1730000001000, "type": "file_created",
  "projectId": "prj-…", "sessionId": "ses-…", "taskId": "tsk-…",
  "message": "Created apps/web/src/x.ts (+42)",
  "meta": { "path": "apps/web/src/x.ts", "insertions": 42 } }

// 2b. a batch of events
[ { /* ActivityEvent */ }, { /* ActivityEvent */ } ]

// 2c. entity upserts — send this when a brand-new session or task appears, so the UI can
//     show it before the first event that references it
{ "entities": { "projects": [...], "sessions": [...], "tasks": [...],
                "fileChanges": [...], "toolActivity": [...] } }
```

Rules the provider enforces:

- **Ordering & duplicates.** Events are accepted only if `seq > lastSeq` (initially the
  snapshot's `lastSeq`, or the highest `seq` in the snapshot's `events`). Anything older or equal
  is dropped silently. The store applies the same rule, so replays and reconnects can never
  double-apply an event.
- **Gaps.** If `seq > lastSeq + 1` the provider records a gap `{from, to}` and shows it in the
  status bar. With a replay URL configured it fetches the missing events first (see §3), then
  accepts the triggering event; without one it accepts the event and marks the gap as
  *not replayed*.
- **Malformed frames** are ignored and surfaced as `connection.error` ("Connected — ignored a
  malformed message"); the socket stays open.
- **Idle watchdog.** If no frame arrives for `idleTimeoutMs` (default 45 s) the socket is treated
  as dead and the reconnect logic runs. If your backend can be quiet for long periods, send a
  heartbeat frame — `{}`, `{"type":"ping"}` or `{"type":"heartbeat"}` (or a plain WebSocket ping).
  Every frame resets the watchdog; heartbeat frames are ignored without any UI notice, while
  other unrecognised JSON produces a non-fatal `connection.error` note.
- **Reconnect.** Exponential back-off (1 s base, 30 s cap, ±25 % jitter), unlimited attempts,
  `reconnectAttempt` exposed to the UI. After every reconnect the provider requests a replay from
  `lastSeq`.

## 3. Replay — `GET replayUrl` (optional)

`replayUrl` is a template; `{fromSeq}` is replaced with the last sequence number the dashboard
has, e.g. `https://api.example.com/bomvo/events?after={fromSeq}`.

Response: `{ "events": [ /* ActivityEvent */ ] }` or a bare array, with **only** events whose
`seq > fromSeq`, oldest first. Events returned by replay go through the same dedupe rules, so
returning a few extra events is harmless.

If replay fails (HTTP error, invalid JSON, contract violation) the provider keeps streaming,
marks the gap as *not replayed* and stores the error text.

## 4. Connection states surfaced to the UI

| `phase` | Meaning | UI tone |
| --- | --- | --- |
| `idle` | Not connected yet | neutral |
| `connecting` | Snapshot request in flight / stream opening | warning (pulse) |
| `connected` | Stream open, events flowing | ok |
| `reconnecting` | Stream dropped, back-off timer running (`reconnectsInMs`, `reconnectAttempt`) | warning |
| `error` | Snapshot failed, configuration missing or contract violation | error |
| `disconnected` | Closed on purpose (settings change / app teardown) | neutral |

`message` carries a human-readable explanation and `error` the technical detail; both are shown
in Settings → Backend connection and in the status bar tooltip.

## 5. What the dashboard will never do

- It never falls back from live mode to the demo universe. When live mode fails, the user sees
  an explicit error with an explicit "Switch to demo data" action.
- It never invents commands, file contents, diffs or reasoning. Missing data is rendered as
  "Not reported" / "—" / "No … reported".
- It never calls an endpoint that is not configured in settings.

## 6. Minimal mock backend for local development

Any static JSON server works for the snapshot; for the socket, a ~40-line `ws` server is enough:

```js
// server.mjs — npm i ws, then: node server.mjs
import http from 'node:http';
import { WebSocketServer } from 'ws';

const snapshot = { generatedAt: Date.now(), lastSeq: 1, projects: [], sessions: [], tasks: [], fileChanges: [], toolActivity: [], events: [] };
http.createServer((req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.end(JSON.stringify(req.url.startsWith('/replay') ? { events: [] } : snapshot));
}).listen(8787);

let seq = 1;
const wss = new WebSocketServer({ port: 8788 });
wss.on('connection', (ws) => {
  const timer = setInterval(() => {
    seq += 1;
    ws.send(JSON.stringify({ seq, at: Date.now(), type: 'progress', message: `tick ${seq}` }));
  }, 2000);
  ws.on('close', () => clearInterval(timer));
});
```

Settings → Backend connection → Live, `http://localhost:8787/snapshot`,
`ws://localhost:8788`, replay `http://localhost:8787/replay?after={fromSeq}` → **Apply & connect**.
