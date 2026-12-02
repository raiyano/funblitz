# Trapdoor Blitz

A mobile-first, 2-player real-time web game. Each 6-second round, both players secretly tap one tile to **CLAIM** and another to **TRAP**. Then everything is revealed. Claim a safe tile and you earn its +1 to +5 points. Claim your rival's trap and you lose 3. If you both claim the same tile, it's a **CLASH** and nobody scores. First to 25 wins.

Plain HTML, CSS and JS. No build step. Multiplayer runs on Firebase Realtime Database through the CDN SDK.

## Files

| File | What it does |
|---|---|
| `index.html` | All screens: home, lobby, game, result, and the How to Play modal |
| `style.css` | Dark neon glassmorphism theme, animations, mobile hardening |
| `app.js` | **Firebase config placeholders at the top**, plus lobby, host-authoritative game loop, UI and Web Audio sounds |
| `net.js` | Small database wrapper with two backends: Firebase, or local two-tab mode |
| `game-logic.js` | Pure rules (board, scoring, win check), shared by the browser and the tests |
| `tests/` | Node unit tests for the rules, plus a Playwright two-player browser test |

## Try it right now (no Firebase needed)

As long as `app.js` still has the `YOUR_...` placeholders, the game runs in **local test mode**: rooms sync between tabs of the same browser.

```bash
npx http-server -p 8080 -c-1 .     # or: python3 -m http.server 8080
```

Open `http://localhost:8080` in two tabs. Create a room in one tab, then join it from the other (or paste the invite link). Opening `index.html` straight from disk also works in most browsers, but a local server is more reliable.

## Firebase setup (about 5 minutes)

1. Go to <https://console.firebase.google.com>, click **Add project**, and create it. You can skip Google Analytics.
2. In the left menu, open **Build → Realtime Database → Create database**. Pick a region and start in **locked mode**. You'll paste real rules in step 5.
3. Open **Project settings** (the gear icon) → **General** → **Your apps** → click the **Web `</>`** icon → register an app. You don't need Firebase Hosting for this step.
4. Copy the `firebaseConfig` values it shows into `FIREBASE_CONFIG` at the top of **`app.js`**. Make sure `databaseURL` is filled in. If it's missing, copy it from the top of the Realtime Database page. It looks like `https://<project>-default-rtdb.firebaseio.com` or `https://<project>-default-rtdb.<region>.firebasedatabase.app`.
5. In **Realtime Database → Rules**, paste these rules and click **Publish**:

```json
{
  "rules": {
    "rooms": {
      "$code": {
        ".read": true,
        ".write": true,
        ".validate": "$code.matches(/^[A-HJ-NP-Z2-9]{4}$/)"
      }
    },
    "moves": {
      "$code": {
        ".read": true,
        "$round": {
          "$pid": {
            ".write": "!newData.exists() || now < root.child('rooms').child($code).child('round/deadline').val() + 750",
            ".validate": "!newData.exists() || newData.hasChildren()"
          }
        },
        ".write": "!newData.exists()"
      }
    }
  }
}
```

The moves rule makes the database itself reject a move written after the round's deadline, using Firebase server time with a small allowance for network delay. This means a lagging or tampered client can't sneak in a late pick.

Once the real config is in, the "Local test mode" note on the home screen disappears and rooms work across devices. You can still force local mode on a configured build with `?local=1`.

## Hosting

The game is just static files, so any static host works. **Use HTTPS**, because the "Copy Invite Link" button relies on the clipboard API, which needs a secure page.

### Option A: Firebase Hosting

```bash
npm install -g firebase-tools
firebase login
firebase init hosting      # choose your project; public directory: "." ; single-page app: No ; don't overwrite index.html
firebase deploy --only hosting
```

You'll get `https://<project>.web.app`. Share `https://<project>.web.app/?room=ABCD`, or just use the in-game Copy Invite Link button.

### Option B: GitHub Pages

1. Push these files to the root of a GitHub repo.
2. Open **Settings → Pages → Build and deployment**, set Source to **Deploy from a branch**, and pick `main` / `(root)`.
3. Your game will be live at `https://<user>.github.io/<repo>/`.

### Option C: Netlify / Vercel / Cloudflare Pages

Drag and drop the folder, or connect the repo. There's no build command, and the output directory is the root.

## How multiplayer works

- **No accounts.** Each browser tab gets a random player id kept in `sessionStorage`, so reloading keeps your seat.
- **Room data** lives at `rooms/{CODE}`. That includes players (name, ready, online), status, scores, stats, and the current round (`n`, `values`, `startAt`, `deadline`, `phase`, `result`, `revealEnd`).
- **Secret moves** live in a separate tree, `moves/{CODE}/r{n}/{playerId}`. Clients write their claim and trap there on every tap, but they never subscribe to it, so the opponent's pick never reaches your screen until the reveal.
- **The host is authoritative.** The room creator's client is the only one that starts rounds, resolves them at `deadline + 400 ms`, writes scores, and advances. Every state change is a database transaction guarded by round number and phase, so a duplicate or stale timer can't double-score.
- **Server-time deadlines.** All deadlines are stored as Firebase server timestamps. Each client corrects for its own clock using `.info/serverTimeOffset`, so both players see the same countdown.
- **Disconnects.** Presence is tracked with `onDisconnect`. If the host drops, the other player takes over as host after about 2.5 s. If either player is offline when a round ends, the game pauses and resumes with a 3-2-1 countdown when they're back.
- **Room cleanup.** A room is deleted when the last player leaves it. Abandoned rooms older than 6 hours can have their codes reused. To purge old rooms automatically, add a scheduled Cloud Function, or periodically delete `rooms` entries whose `createdAt` is old.

**Honest limitation:** without a server (Cloud Functions) or Firebase Auth, a determined player with dev tools could read the `moves` tree mid-round, or write fake scores, since the host is just another browser. That's fine for casual play with friends. To make it cheat-proof, move `resolve()` from `app.js` into a Cloud Function and lock `moves` reads to the function only.

## Rules details

- Board: 5×5. Each tile is a random +1 to +5 and refreshes every round.
- Claim and trap must be different tiles. Tapping your claimed tile in TRAP mode moves the trap there and clears the claim, and vice versa. Tap a selection again to clear it.
- A clash (same claim) is 0 for both, even if one of you trapped that tile.
- Scores can go negative.
- If both players pass 25 in the same round, the higher score wins. An exact tie keeps going (sudden death).
- On the result screen, **Traps Triggered** counts how many times your trap caught your opponent. **Traps Hit** counts how many times you walked into theirs.
- **Rematch** can be tapped by either player. It resets scores and starts a fresh board straight away.

## Tests

```bash
node --test tests/logic.test.js         # rules: scoring, traps, clash, win, room codes

# Two-player browser run (local mode): needs Playwright + Chrome
npx http-server -p 8765 -s -c-1 . &
node tests/e2e.js                       # create → join via link → ready → trap round → clash round → win → rematch → host drop
```

## Mobile notes

- `touch-action: manipulation` is set on everything, and `gesturestart` and multi-touch `touchmove` are blocked. Together these stop double-tap zoom and pinch zoom, including on iOS Safari, which ignores `user-scalable=no`.
- Inputs use a 16 px font so iOS doesn't zoom in when you focus them.
- The layout uses `100dvh` and safe-area insets, so the board fits under the iPhone notch and above the home bar without scrolling. This was tested at 320×568, 390×844 and 412×915.
- Audio is unlocked on the first tap, which is an iOS requirement. All sounds are synthesized with the Web Audio API.
