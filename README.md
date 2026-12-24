# OBJECTION!

A courtroom improv party game for 3 to 8 players, one phone each. No accounts, no downloads.

One player is the **Witness**, accused of something ridiculous. Everyone else is a **Lawyer** with a secret target, such as "mention a family member". Lawyers try to make the Witness say it. The Witness tries to work out what each Lawyer is after.

---

## HOW TO PLAY

1. The Witness reads the charge and the evidence out loud.
2. Lawyers take turns asking about the evidence, against a clock. **Stuck? Tap a piece of evidence** to get a question about it.
3. If the Witness does your target on your turn, tap **They said it!** It counts unless most of the others vote no. **+2 points.** If they do vote it down, the Witness gets 1 point, since your target is now out.
4. If time runs out, or the Lawyer taps **No more questions**, the Witness picks what that Lawyer was after from six choices. **+1 point** if right. The other Lawyers can guess along for pride, not points.
5. When every Lawyer has asked, the next player takes the stand.

Everyone is the Witness equally often, then the highest score wins. If scores are tied, more correct guesses wins; if those are tied too, the win is shared. Everyone also gets a title, such as Smooth talker or Poker face.

A target you've had before won't come back to you in the same game, as long as there's another one free.

### Objections

Each Lawyer has one objection per case. Pick a reason: leading, relevance, vague, speculation or compound. The clock stops while the other Lawyers vote (with 3 players, the Witness decides).

- **Sustained:** the asking Lawyer loses 10 seconds.
- **Overruled:** they gain 10 seconds.

### Turn length

| Players | Seconds per turn | Times each player is Witness | Turns in a game |
|---|---|---|---|
| 3 | 60 | 2 | 12 |
| 4 | 60 | 1 | 12 |
| 5 | 45 | 1 | 20 |
| 6 | 45 | 1 | 30 |
| 7 | 45 | 1 | 42 |
| 8 | 45 | 1 | 56 |

### Dropping out

Refreshing or losing signal puts you back in your seat. If you're gone longer than 45 seconds during a game, it goes on without you. In the lobby you have 10 minutes, so there's time to text the invite. If the host is away, the next player gets the host's buttons until they're back. Join again with the same name and code to get your score and seat back.

---

## RUN IT

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. On a phone on the same Wi-Fi, use your computer's address, such as `http://192.168.1.X:5173`. `npm run dev` makes the game reachable by other devices on your network.

### Test it on your own

Open three tabs at `http://localhost:5173` and join the same game from each. While you're developing, every tab is a separate player and keeps its seat when you refresh. Open new tabs rather than duplicating one, because a duplicate copies the player too. In the real build, a browser is one player however many tabs it has.

```bash
npm test               # rules, rejoining and a live-server game
npm run sim -- 20000   # simulated win rate by seat, for 3 to 8 players
npm run build          # builds the client into client/dist/
npm start              # serves everything on PORT (default 3001)
```

To deploy, connect the repo to a [Render](https://render.com) web service; it reads `render.yaml`. Other options are in [HOSTING.md](HOSTING.md).

---

## CHANGE THE CONTENT

Edit the JSON in `server/config/` and restart.

- **`cases.json`**: 100 cases, each with a charge, 3 pieces of evidence (each with a question to ask about it), 3 general questions and the names of 12 targets that suit it.
- **`targets.json`**: the 149 targets the cases share. Changing a target here changes it in every case that uses it.
- **`gameConfig.json`**: turn length, player limits, points and objection time.

When you pick targets for a case, choose ones that:

- **come up naturally:** the charge, evidence or questions give a Lawyer a way there
- **aren't automatic:** skip "name a fruit" for a lemonade seller
- **don't overlap:** skip "a family member" next to "a child", or the six choices get confusing

---

## HOW IT'S BUILT

```
server/
  game.js          All the rules. No networking, so it's easy to test.
  index.js         Express and Socket.io: passes player actions to game.js
  config/          Cases and settings
  tools/seatSim.js Checks that no seat has an advantage
  test/
client/src/
  useGame.jsx      The connection and the current game
  useAtmosphere.js When to play sounds, buzz and keep the screen awake
  sound.js         The sounds, made in the browser with no audio files
  App.jsx          Picks the screen
  screens/         Home, Lobby, Courtroom, CaseEnd, Verdict
  parts/           Shared pieces
  index.css        All the styling
```

The server runs the game and the clock. It sends each player only what they're allowed to see, so nobody can find another Lawyer's target in the browser tools.

The background color tells you your role: yellow is your turn, blue is the Witness, cream is listening, red is an objection and green is a claim.
