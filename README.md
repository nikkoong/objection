# OBJECTION! — Multiplayer Web Game

Fast-paced courtroom improv party game. No accounts, no downloads: just open a link on your phone.

**OBJECTION!** is a party game where lawyers try to secretly manipulate a witness into saying or doing something, while other lawyers can interrupt with **OBJECTIONS**.

---

## THE IDEA

- One player is the **Witness**, put on the stand in an absurd courtroom scenario. Their phone is the game controller.
- Everyone else is a **Lawyer**, each holding a secret Target card.
- Lawyers question the Witness one at a time, clockwise.
- Any lawyer can spend an **Objection Token** at any moment to yell **"OBJECTION!"** — the timer auto-pauses while the Witness rules.
- The Witness decides: **Sustained** (turn rotates) or **Dismissed** (objector loses another token).
- First lawyer whose target gets triggered wins the round. If the timer runs out — no one scores.

---

## QUICK START (local)

```bash
npm install
npm run dev
```

- Server: `http://localhost:3001`
- Client: `http://localhost:5173`

On mobile: use your machine's local IP, e.g. `http://192.168.1.X:5173`

---

## DEPLOY TO RENDER (recommended)

1. Push this repo to GitHub.
2. Create a new **Web Service** on [Render](https://render.com), connect the repo.
3. Render will auto-detect `render.yaml` and use:
   - **Build:** `npm install --include=dev && npm run build`
   - **Start:** `npm start`
   - **Env:** `NODE_ENV=production`
4. Your game is live. Share the URL with players.

> The free tier spins down after inactivity — the first player to open the link may wait ~30s for a cold start.

---

## HOW TO PLAY

### Setup
- Minimum 3 players (recommended 4–8).
- One player creates a room, shares the 4-character room code.
- Host picks the round timer: **Auto** (1 min per lawyer, computed automatically) or a manual preset (1–6 min).
- Host starts the game — roles are assigned automatically.

### Roles
| Role | Count | Job |
|------|-------|-----|
| Witness | 1 | Answer questions; survive the timer |
| Lawyer | Everyone else | Make the Witness trigger your secret Target |

### Round flow
1. Witness reads the Scenario aloud.
2. Witness starts the timer.
3. Lawyers ask questions **one at a time**, clockwise.
4. **At any point** before the Witness answers, a lawyer can spend a token and call **OBJECTION!** — they must name the type immediately. The timer **auto-pauses** until the Witness rules.
5. Witness rules: **Sustained** → turn rotates. **Dismissed** → objector loses another token. The timer auto-resumes.
6. If a Lawyer's target gets triggered → reveal it. Lawyer +1, Witness +1. Round ends.
7. If the timer runs out → no points. Round ends.
8. The outgoing Witness controls "Next Round" at the round-end screen. The Witness role rotates clockwise.

### The five objections
| Type | Reason |
|------|--------|
| **Leading** | You suggested the answer |
| **Relevance** | Nothing to do with the case |
| **Vague** | Question is unclear |
| **Speculation** | Asking the witness to guess |
| **Compound** | Multiple questions at once |

### Scoring
| Event | Points |
|-------|--------|
| Lawyer reveals target | Lawyer +1, Witness +1 |
| Timer runs out | No points |
| Objection dismissed | Objector loses 1 extra token |

Each lawyer starts with **3 objection tokens** by default (4 in games with 5+ players).

First to **7 points** wins the game.

---

## THE WITNESS CONTROLLER

The Witness's phone runs the round — no host dashboard needed:

- **Timer controls** — start / pause / reset. The timer auto-pauses whenever an objection is raised, and auto-resumes after the Witness rules.
- **Next Lawyer** — advances the turn clockwise after the witness answers.
- **Objection rulings** — a full-screen **OBJECTION!** overlay appears with Sustained / Dismissed.
- **End Round Early** — ends the round with no points.

---

## STAYING CONNECTED

- Your identity is stored in the browser, so **refreshing the page or losing connection auto-rejoins you** to your room with your score, tokens, and secret target intact (30-second reconnect window).
- If you leave mid-game, your slot is preserved — you can **rejoin by typing the same name**.
- If the Witness disconnects mid-round, the round ends safely with no points.

---

## CUSTOMIZING CONTENT

All cards live in `server/config/`. No code changes needed — just edit JSON and restart.

| File | Contains |
|------|----------|
| `scenarios.json` | Courtroom scenario strings (array) |
| `targets.json` | Secret target card strings (array) |

All balance values (token counts, timer bounds, scoring, player limits) are in `server/config/gameConfig.json`.

---

## PROJECT STRUCTURE

```
objection/
├── server/
│   ├── index.js              # Express + Socket.io, all event handlers
│   ├── gameState.js          # In-memory room state, all game logic
│   └── config/
│       ├── gameConfig.json   # Token counts, scoring, timer, player limits
│       ├── scenarios.json    # Scenario cards
│       └── targets.json      # Target cards
├── client/
│   └── src/
│       ├── App.jsx           # Phase-based router
│       ├── socket.js         # Socket.io client (auto-connect, reconnect)
│       ├── config/
│       │   └── gameConfig.js # Client timer presets (mirror of server config)
│       ├── context/
│       │   └── GameContext.jsx  # All socket state & actions
│       └── components/
│           ├── Landing.jsx
│           ├── WaitingRoom.jsx
│           ├── WitnessView.jsx
│           ├── LawyerView.jsx
│           ├── RoundEnd.jsx
│           ├── HowToPlay.jsx
│           ├── ObjectionsFAQ.jsx
│           ├── Scoreboard.jsx
│           └── Timer.jsx
├── render.yaml               # Render deploy config
├── HOSTING.md                # Hosting options comparison
└── EDGE_CASES.md             # Production edge case audit
```

---

## PRODUCTION BUILD (manual)

```bash
npm run build   # builds client → client/dist/
npm start       # serves everything on PORT (default 3001)
```
