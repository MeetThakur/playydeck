# Playdeck

*Eleven quick multiplayer games for friends, in the browser.* Make a room, send the link, play. Works on laptops and phones, light and dark.

[![Watch the Playdeck trailer](docs/media/trailer.jpg)](docs/media/trailer.mp4)

*▶ [Watch the 35-second trailer](docs/media/trailer.mp4) (sound on), filmed from the real games and sped up in places.*

| Game | Players | In one line |
|---|---|---|
| **Pivot!** | 1–8 | All of you carry one sofa. Mind the vase. |
| **Hang On** | 1–8 | One rope, one mountain. If you let go, they all feel it. |
| **Everything's Fine** | 2–8 | A sinking submarine where everyone has somebody else's instructions. |
| **Shove** | 2–8 | Aim in secret, launch together, don't fall off. |
| **Dibs** | 2–6 | Call dibs out loud, then secretly decide whether you meant it. |
| **Forgery** | 3–8 | Draw it from memory. One of you never saw it. |
| **Rank Panic** | 3–8 | How well do you know your friends' terrible taste? |
| **Barricade** | 2–4 | Race to the crown and wall off everyone else. |
| **Battleship** | 2–4 | Hide your fleet, sink everybody's. |
| **Blindspot** | 2–5 | Everyone can see who you are, except you. |
| **Storychain** | 2–8 | Write a story together and smuggle in a word. |

- **No accounts, no database.** Rooms live in memory and are joined with a code or link (`/?room=ABCDE`). Optional [login, friends and cloud lists](#accounts-optional) switch on when Supabase is configured.
- **One room, all night.** The host can switch games without anyone leaving, and the room keeps a tally of wins.
- **Your own character.** Pick a colour, one of 20 shapes, a hat (23 of them) and a face; it is remembered in your browser and follows you into every game.
- **Bots** can fill seats in Pivot!, Hang On, Shove, Dibs, Barricade and Battleship, so you can try those alone.
- **Keyboard or thumb.** Pivot! and Hang On use WASD or the arrow keys plus Space on a laptop, and a thumbstick and button on a phone.
- **Dropping out is fine.** You have 60 seconds to come back to your seat.
- **The server is the referee.** It checks every move, owns every timer, and only sends each player what they are allowed to see.

## Contents
[The games](#the-games) · [Repo layout](#repo-layout) · [Setup](#setup) · [Develop](#develop) · [Test](#test) · [Configuration](#configuration) · [Accounts](#accounts-optional) · [Deploy](#deploy) · [Known limitations](#known-limitations) · [Security notes](#security-notes)

## The games

<table>
<tr>
<td width="33%"><img src="docs/media/pivot.jpg" alt="Four movers turning a sofa through a hallway"><br><b>Pivot!</b></td>
<td width="33%"><img src="docs/media/hangon.jpg" alt="Climbers on one rope catching a friend who slipped"><br><b>Hang On</b></td>
<td width="33%"><img src="docs/media/fine.jpg" alt="Tentacles across a submarine control panel"><br><b>Everything's Fine</b></td>
</tr>
<tr>
<td width="33%"><img src="docs/media/dibs.jpg" alt="Five arms grabbing dishes at once"><br><b>Dibs</b></td>
<td width="33%"><img src="docs/media/forgery.jpg" alt="Four drawings, one stamped FAKE"><br><b>Forgery</b></td>
<td width="33%"><img src="docs/media/rankpanic.jpg" alt="Ranking the best thing to be stuck in for six hours"><br><b>Rank Panic</b></td>
</tr>
<tr>
<td width="33%"><img src="docs/media/blindspot.jpg" alt="Friends wearing cards that only the others can read"><br><b>Blindspot</b></td>
<td width="33%"><img src="docs/media/storychain.jpg" alt="A story line that reads: The mayor arrived, wearing only a gondola"><br><b>Storychain</b></td>
<td width="33%"><img src="docs/media/shove.jpg" alt="Pieces knocked off a round table"><br><b>Shove</b></td>
</tr>
<tr>
<td width="33%"><img src="docs/media/barricade.jpg" alt="A board of walls around a crown"><br><b>Barricade</b></td>
<td width="33%"><img src="docs/media/battleship.jpg" alt="A battleship on fire and sinking"><br><b>Battleship</b></td>
<td width="33%"><img src="docs/media/home.jpg" alt="The homepage with all eleven games"><br><b>The homepage</b></td>
</tr>
</table>

### Pivot!
Everyone holds one heavy thing by the edge and pushes where they steer. Push together and it moves; push apart and it turns. Holding the button lets you shuffle round to a better spot. Six houses, from a sofa through one door to Grandad, asleep, past three cats. Bumps and breakages come off a £500 deposit, being late costs £150 and another go, and at zero you're fired.
Alone, you carry normally and hold the button to turn. `server/test/pivot.test.ts` checks every house can be got through by 1, 2, 4 and 8.

### Hang On
Climbing wears your grip out and ledges give it back. If you slip, you hang from whoever is beside you on the rope. If they're holding on they catch you, friends next to them share the weight, and holding on while steering up hauls you in. A storm rises behind you; rocks, wind, bare ice, crumbling ledges and territorial goats do the rest. Camps are checkpoints, and the team shares three rescues.
Mountains are dealt from hand-drawn pieces, and only ones with a rest within reach all the way up are used.

### Everything's Fine
You each have a panel of silly controls, and the orders for them appear on other people's screens, so you have to talk. Missed orders and wild button-mashing damage the hull. Survive seven dives. With four or more, one of you can secretly be a stowaway who wants to sink it. If fewer than two of you are connected, everything waits.

### Shove
Everyone aims in secret, then all the pieces launch at once. Points for knocking people off and for being last on the table, whose edge crumbles every turn. Once you're out you hide banana skins.

### Dibs
Each round, dishes worth 1 to 9 points land on the table. First everyone **calls dibs** on one, and all the calls are shown. Then everyone **grabs** in secret, and all the hands shoot out at once.

| At a dish | Result |
|---|---|
| You called it and came alone | You get it |
| You sneak in and nobody is guarding it | Double points |
| Several sneaks, nobody guarding it | They split it |
| One thief, and the owner is there | The thief is slapped and hands the owner up to 2 points, never more than they have |
| Two or more thieves against one owner | They shove the owner aside and split double |
| Two or more owners | They fight, nobody eats, and the dish is worth 1 more next round |

Everyone's record of kept promises is public. From round 3 one dish is covered and one player peeks at it. The last course counts double.
`server/test/dibs.test.ts` plays bots against always-honest and always-lying players to keep both from running away with a 4-player game. With 6 players, lying pays better.

### Forgery
Everyone sees an odd picture for a few seconds, then draws it from memory. One player, the **forger**, never saw it. While drawing they get three peeks over other people's shoulders, and whoever is peeked at feels it, though not by whom. Then all the drawings go up and everyone votes for the fake.
Caught (strictly the most votes): 2 points for everyone who voted right. Escaped: 3 for the forger, and 1 for anyone who saw through them anyway. The server never tells other players who the forger is before the reveal.

### Rank Panic
One player secretly ranks five absurd options while everyone else predicts their ranking. Each of the ten pairs in the right order counts, but guessing blind gets five, so only pairs beyond that score; a perfect list earns 3 extra. The person being ranked earns what the table averages, so it pays to be honest. Hosts can add their own prompts.

### Barricade
First to the crown at the centre of an 11×11 board wins. Each turn, take a step (jumping neighbours) or lay a two-tile wall; aiming a wall shows how many extra steps it costs each rival. Nobody can ever be sealed off completely. Power tiles: **bricks** (+2 walls), **boots** (move again), **hammer** (walk through a wall and break it).

### Battleship
Place five ships, then take turns firing at any rival. Three ships carry a one-use weapon, lost if the ship sinks first: **scout plane** (carrier, looks at 3×3), **barrage** (battleship, a plus of five squares) and **torpedo** (submarine, runs along a row or column until it hits something).

### Blindspot
Everyone wears a card only the others can read. On your turn ask a yes/no question, typed or out loud on a call, or make one guess. Answers flip over together. Solving first scores most; a wrong guess only passes your turn. Play a built-in deck or your own list.

### Storychain
Take turns adding a line, usually seeing only the one before. Each line must hide a **secret word**. At the end everyone hunts for the smuggled words, then the story is read out and the culprits unmasked: a point for each word you catch, and one for each friend you fool.

## Repo layout

```
shared/   The protocol: Zod schemas, event payloads, snapshot types, constants
server/   Node + TypeScript + Socket.IO (Express only serves /health)
  src/engines.ts        one small interface every game implements
  src/gameServer.ts     sockets, sessions, rate limits, timers, bots, switching games
  src/table.ts          seats, host, clock and reconnects, shared by the newer games
  src/live.ts           the 60-a-second world beside the rules, for Pivot! and Hang On
  src/<game>/           pure rules (state + action -> state + events), per-player snapshot, bot
client/   React 19 + Vite 7 + Tailwind CSS 4 + motion
  src/ui/               the shared table: Stage, Lobby, Finale, Piece (players), controls
  src/lib/live.ts       glides between server updates and sends the thumbstick
  src/lib/sound.ts      every sound, synthesised in the browser
  src/screens/<game>/   one folder per game (`game/` on the server is Blindspot)
DESIGN.md               the design rules; read before touching the client
docs/MANUAL_TESTING.md  checklist for real browsers, phones and bad networks
docs/media/             trailer and screenshots
supabase/               optional schema for login, friends and cloud lists
render.yaml             Render blueprint for the server
```

**Adding a game:** add its type and schemas in `shared/`, an engine in `server/src/<game>/` registered in `engines.ts`, its events in `gameServer.ts`, and a screen in `client/src/screens/<game>/` listed in `App.tsx`, `ui/Lobby.tsx` and `ui/Scene.tsx`.

Tailwind **v4** is used with the `@tailwindcss/vite` plugin (no `tailwind.config.js`; theme tokens live in `client/src/index.css`).

## Setup

Requires Node **22.9+** (see `.nvmrc`) and npm 10+.

```bash
npm install
```

## Develop

```bash
npm run dev
```

This builds `shared`, then starts the server on <http://localhost:3001> and the client on <http://localhost:5173>. Open the client in two tabs
(each tab is its own player) to try it. Defaults work with no configuration; copy `server/.env.example` to `server/.env` and `client/.env.example` to
`client/.env` to change them. `server/.env` is loaded by `npm run dev`; the client reads `VITE_*` variables at build/dev time.

## Test

```bash
npm run build   # shared -> server -> client (typecheck + production bundle)
npm run test    # shared build, then server and client test suites
```

- `server/test/*.test.ts`: the pure game engine (rules, scoring, timers, disconnects, privacy) and **Socket.IO integration tests** that use
  `socket.io-client` to simulate tables of up to 8 players, including full multi-round games, rate limits, room expiry, reconnects and leak checks.
  Time-based tests run on a shortened clock (`timerScale`, `disconnectGraceMs` config knobs that stay at 1 / 60 s in production).
- `client/src/test`: the client store (sessions, resume, errors), screens and the list editor, with React Testing Library.
- Real devices and networks: follow [`docs/MANUAL_TESTING.md`](docs/MANUAL_TESTING.md).

There is no linter configured, so there is no `npm run lint`.

## Configuration

### Server (`server/`)

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3001` | Port to listen on (hosts usually inject this). |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Allowed frontend origin(s), comma separated, no trailing slash. **Required when `NODE_ENV=production`** (the server refuses to start without it). Used for CORS on `/health` and to reject WebSocket handshakes from other sites. |
| `TRUST_PROXY_HOPS` | `0` | Number of trusted reverse proxies in front of the server (Render/Railway/Fly: `1`). Used to find the real client IP for rate limits. Don't set it higher than the truth. |
| `MAX_ROOMS_PER_IP` | `3` | Active rooms one IP may have created. |
| `MAX_ROOMS` | `2000` | Total rooms the server will hold. |
| `CREATE_ROOM_LIMIT` | `5` | Rooms one IP may create per 10 minutes. |
| `JOIN_LIMIT_PER_MIN` | `30` | Join/resume attempts per IP per minute (also slows code guessing). |

Fixed in code: rooms are deleted after 30 minutes with nobody connected, max message size 64 KB, 60 s disconnect grace.

### Client (`client/`)

| Variable | Default | Purpose |
|---|---|---|
| `VITE_SERVER_URL` | `http://localhost:3001` | URL of the game server (HTTPS in production, no trailing slash). Baked in at build time. |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | unset | Optional. Enables login, friends and cloud lists; see [Accounts](#accounts-optional). Leave unset to run without accounts. |

## Accounts (optional)

Every game works without this. Login is a username and a password: no email, no verification, and so **no way to reset a forgotten password**.
You can change one you know from the account menu, which also logs out your other devices.

1. Create a [Supabase](https://supabase.com) project.
2. Run **every** file in `supabase/migrations`, in filename order, in its SQL editor (or with `supabase db push`). Don't stop after the first: it leaves
   the tables open to anyone holding the public key, and the later ones close them.
3. Put the project URL and its public (anon) key in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, then rebuild the client. Never use the service role key here.

How it stays private: the public key can't read or write any table, only call the `playdeck_*` functions. Logging in returns a token that lasts 90 days, and the database
keeps only a hash of it. New passwords need at least 8 characters, and 10 wrong tries for one username within 10 minutes lock it until they age out. Wrong tries at changing a password count too.

Free Supabase projects pause after a quiet spell. Login, friends and cloud lists stop until you resume the project in its dashboard; the games carry on.

## Deploy

The frontend is a static site; the backend needs a host that supports WebSockets and keeps **one** long-lived Node process
(rooms are in memory, so don't scale to more than one instance). Deploy the server first so you know its URL.

### 1. Backend (Render, Railway or Fly)

**Render** (blueprint included): create a new *Blueprint* from this repo, or a *Web Service* with:

- Build command: `npm ci --include=dev && npm run build -w @whoami/shared && npm run build -w @whoami/server`
  (`NODE_ENV=production` would otherwise skip the packages the build needs)
- Start command: `npm run start -w @whoami/server`
- Health check path: `/health`
- Environment: `NODE_ENV=production`, `TRUST_PROXY_HOPS=1`, `CLIENT_ORIGIN=https://<your-frontend-domain>`, Node 22+
- Instances: exactly **1**

**Railway:** same build/start commands, add the same variables, expose the service publicly (it provides `PORT`).
**Fly.io:** needs a `Dockerfile` (not included): build with the same commands, run `node server/dist/index.js`, one machine, set `TRUST_PROXY_HOPS=1`.

Check it: `curl https://<server>/health` → `{"ok":true}`.

> **Stuck on "Waking up the server…"?** If `/health` answers but the site never connects, the server is rejecting the browser's origin. `CLIENT_ORIGIN` must list
> **every** frontend URL you serve the site from, comma separated and exact (e.g. `https://my-site.vercel.app,https://my-old-name.vercel.app`). Changing the frontend's
> domain means updating it on the server and redeploying. You can test it with
> `curl -s -o /dev/null -w '%{http_code}' -H 'Origin: https://<frontend>' 'https://<server>/socket.io/?EIO=4&transport=polling'` (200 = allowed, 403 = blocked).

### 2. Frontend (Vercel, Netlify or Cloudflare Pages)

Connect the repo, with the **repository root** as the project root (it's an npm workspace), and set:

| Setting | Value |
|---|---|
| Install command | `npm ci` |
| Build command | `npm run build -w @whoami/shared && npm run build -w @whoami/client` |
| Output directory | `client/dist` |
| Environment variables | `VITE_SERVER_URL=https://<your-server-domain>`, plus the two [Supabase ones](#accounts-optional) if you want login |

The app is a single page driven by the `?room=CODE` query string, so no rewrite rules are needed.
Then put the frontend's final URL into the server's `CLIENT_ORIGIN` (exact origin, e.g. `https://blindspot.pages.dev`, no path) and redeploy the server.
Use HTTPS for both so the browser connects over `wss://`.

### 3. Smoke test

Open the site in two browsers, create a room in one and join from the invite link in the other, then work through [`docs/MANUAL_TESTING.md`](docs/MANUAL_TESTING.md).

## Known limitations

- **Rooms live in memory.** A server restart or redeploy ends every game; players see "Your previous room has ended". Only one server instance is supported.
- **Answers are on the honor system.** The people answering see your identity (that's the game). Nothing stops a friend on Discord from blurting it out,
  and the server can't know whether "Yes" was true.
- **Free-tier cold starts.** Free hosts sleep when idle; the first visit can take up to a minute. The home screen shows "Waking up the server…" while it connects.
- **Saved lists are per browser** unless you log in (then cloud decks sync). Local lists live in `localStorage`; export a file to move one. Clearing site data deletes them.
- **Everyone gone means everything stops.** Pivot! and Hang On stand still while nobody is connected, and a room is deleted after 30 minutes empty.
- **Seats are tied to a browser.** Your seat is tied to a token kept in that browser (even with login), so closing the tab for good means rejoining with a new name.
- **Room limits are per IP.** Players sharing one network (a school, an office) share the room-creation and join budgets.
- **Only built-in categories have server-side lists;** the hand-written built-in lists are small (24 items each).
- New players can join any game in the lobby. Blindspot also allows new players to join between rounds.

## Security notes

This is a small hobby project, not a hardened service. What it does: validates every incoming event with shared Zod schemas, never trusts client-supplied
IDs/turns/scores/host status, binds each socket to a server-held session, sends per-player filtered snapshots, compares reconnect tokens in constant time, restricts
CORS and WebSocket origins, rate-limits room creation and joins per IP and repeated invalid actions per connection, caps message and list sizes, and renders all user text as plain text.
If you turn on login, passwords are stored as bcrypt hashes behind the functions described in [Accounts](#accounts-optional).
What it doesn't do: check who joins a room (anyone with the code can, logged in or not), encrypt beyond what your host's HTTPS provides, or survive a determined attacker.
Don't reuse any of it for anything sensitive.
