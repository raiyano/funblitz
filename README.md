# Trapdoor Blitz: Castle Edition (v8.21.0)

A mobile-first real-time web game for 2 to 4 players (or against computer knights) set in a torch-lit castle. Each 12-second round, everyone secretly picks one trapdoor to **CLAIM** and another to **TRAP** (press and hold a door to trap it straight away). Then everything is revealed. A safe claim wins the door's gold, a trapped claim collapses and costs gold, and doors claimed by two or more players **CLASH** for nothing. Every door that was claimed or trapped falls away for good; when too few remain a fresh hall is built.

New in 9.2 (steady and calm): rounds last 15 seconds, the round results stay up for 7 seconds, every round opens with a 2-second "Round N · get ready", the VS intro lasts 7 seconds and tournament bouts have longer breaks. The game screen is simpler: one top bar with the round, the mode goal and a big timer, then one card per knight with their name and score. In **Team Battle** the top bar shows "Your team" and "Rivals" panels with team totals and progress bars toward the target, and the round results open with each team's gain for the round before each knight's line.

New in 9.1 (the board comes first): the game screen is rebuilt around a bigger board with taller doors that are easier to tap, and the top bar, status line and buttons are smaller. The mode goal moved into the top bar (tap it for a tip). Before a match, a **full-screen VS intro** lists every knight with their shield, name, whether they are a player or computer, and their hero, plus the goal and its own countdown. After each round a **round report** says in plain words what happened to each knight and why, with their gold change: claimed a 3-gold door, stepped on Bors's trap, clashed with Cador, trapped Gawain. **Team Battle**: teammates can no longer pick or trap the same door. Your ally's doors are dimmed with their name on them, and a door you both took at the same moment is given to one of you. **Results**: Leave and Rematch sit side by side at the top, there is no quick-play button, the daily bonus note is gone, Replay, Share and Details have new icons, and the text is darker and larger.

New in 9.0 (tournaments and teams): **Tournament Hall**. Knights who are not in the live bout now wait in a Hall instead of being dropped into the arena: it shows the full bracket (who plays whom, scores, ● LIVE and NEXT tags, the champion's trophy), the live bout's score, and your next opponent. While you wait you can **call the winner** of the live bout (+5 🪙 when you're right), **cheer** a knight (they see it in the arena), play a quick **dodge-the-trap** warm-up, or tap **Watch the live bout**. Bouts between two computer knights now run side by side with the human bouts of their round, with a ticking score, instead of finishing instantly. **Team Battle**: you see your teammate's pick and trap live on the board (dashed green 🤝 PICK, dashed red 🤝 TRAP with their name), an ally bar under the status line, and a warning when you both pick the same door (you would clash). Your own picks and traps are now impossible to mix up: a green ✔ PICK ribbon and glow, and a red ☠ TRAP ribbon with hazard stripes. **Simpler results**: big team cards for Team Battle, three "Your battle" numbers (gold, traps sprung, best streak) with the rest as small chips, and the highlights, coach tip and gold chart folded into "Full battle report". **Arcade polish**: score cards with your hero and the bot's difficulty icon, a big "Your turn" / "thinking…" banner, rules folded behind a ? button once you've played, door flip and floating +gold animations, and a result card with your win streak. Treasure Hunt fades doors the clues have ruled out and counts where the chest could be (not on Hard). Dragon's Hoard shows your pile, the chance the next door hides a dragon, and what banking now would give you, with progress bars toward 30. Memory Duel shows pairs left, a combo for pairs in a row, a red flash on misses, and a quick peek at every door on Easy. The Arcade menu shows your best win streak and win rate per game. No database rule changes.

Also in 9.0 (clearer and calmer): matches start after a **5-second countdown** and rounds last **12 seconds** (Speed Blitz keeps 4 s). The mode vote lasts 20 s and shows a **short ballot of 4 modes plus 🎲 Surprise me**, with every mode one tap away under "All modes"; each card says in one line how you win. Before round 1 a **VS card** shows who you are fighting, the mode and its goal. A mode pill in the arena repeats the goal when tapped. Higher-contrast text, larger rival names on the scoreboard, green CLAIM and red TRAP buttons. The **result screen fits without scrolling**: placings, three numbers, "Play <mode> again" and Rematch, and a Details link for the rest (no graphs). Start Game no longer asks for a hero or battlefield. The Tournament Hall says "You're up next" and puts Watch live inside the live bout card.

**Launch kit**: a landing page at [`/welcome/`](https://raiyano.github.io/funblitz/welcome/) with a 40-second trailer recorded from real gameplay (phone-size `welcome/media/trailer.mp4` and widescreen `trailer-wide.mp4`), how-to-play steps, features and share buttons. `og-card.jpg` is the 1200×630 picture that link previews show on WhatsApp, X, Discord and the rest; both the game and the landing page point to it. The service worker leaves `/welcome/` alone so the offline game is never replaced by the landing page.

New in 8.21 (heroes first): My Castle, the kingdom, gear and crafting, Squire's Training, hero talents and card upgrades are gone. In their place the Heroes tab has 15 heroes on a big animated stage, each with a live mini-board demo of its power and a Hero Mastery bar. New knights start as the **Squire** (no power, but may draw a random power card every 4th round), and four new heroes join: **Bard** (Lullaby puts rival traps to sleep), **Merchant** (Haggle: +5 on a safe claim), **Warden** (Reflect: a trap that catches you hurts its setter) and **Pirate** (Plunder: steal 2 from every richer rival). The Shop, My Hero and Powers Book were redrawn; Banner & Crest has tabs for 20 colors, 11 patterns with a second color, 24 crests and 6 rims, plus "Surprise me". The Arcade has Easy, Normal and Hard bots (harder pays more). Also: a Hall of Foes with every Castle Climb boss, heroes that idle in the lobby, a victory pose on the results screen, a battle theme for each hall, tension music in the last 5 seconds, a sound for every hero power, crowd cheers in friend rooms, a dragon roar for bosses, a Voices volume slider, high-contrast mode, a safe-name filter, a recovery code that copies your save to the cloud for a new phone, and automatic error reports (no personal info). The recovery code and error reports need the new `recovery` and `errors` parts of `database.rules.json`, so publish the rules again.

Also in 8.20: the drawn gold coin replaces every 🪙 in the game. Every purchase (shop, gear, forge, talents, card upgrades, halls/events/hazards, castle and kingdom) opens a window with a preview, what it does and the price, and asks before spending. Rooms with two or more real players open every mode, hall, hero power and card for everyone; vs-computer and Castle Climb keep the level rules. The tester's Google account (matched by a SHA-256 hash of its address) gets everything unlocked.

New in 8.20 (real progression): every power is used once per match. A hero with a power never draws power cards; a hero without one may draw one random card every 4th round, and once it is used there are no more that match. The ultimate is retired, and the Second Wind talent lets a hero power be used twice. Knight levels go to 60 on a longer curve (old saves keep their level), and modes, heroes, cards and magic doors open more slowly (up to level 20). Castle Climb chapters need knight levels 8, 14 and 20, and every floor asks for gear Might: under it, bosses start with extra gold. Gear has Might, upgrades cost gold and Iron Shards (from every win and from salvaging spares), and the Forge crafts all five sets, each opening at a knight level. The shop has 17 new items, some needing a level, and gold prices went up by about half. The Season Pass gives something every tier (gold, gems, shards, gear chests), has six Pass-only cosmetics, three weekly quests and bonus chests after tier 30. Also: Queen Amara's Court and the Bestiary were removed, the Friends tab opens on your friends list once you have friends, the Trophy Hall fits one screen, settings icons match the theme, the Normal skill button is easier to read, and signing in waits for Firebase before reading your save (with clearer messages if the rules block it). `database.rules.json` holds the rules to paste into Firebase.

New in 8.19 (simpler, less scrolling): the home screen fits a small phone (a short logo, Story, the Court and the Arcade as three small cards, and a top bar of five equal round buttons with your level on the shield). Settings has five short tabs (Sound, Music, Look, Save, More) with bigger, darker text. Kingdom and Progress are two-column card grids. The vs-computer screen shows players, skill, hero and one "Battlefield" button (halls, events and hazards moved into that pop-up), with a round back button. Training Grounds was removed from the menu. Banner & Crest now shows each crest properly (a duplicate icon id made every crest look the same) and fits one screen; deeds moved to the Trophy Hall, which has Stats, Trophies and Deeds tabs. Shop items show a real door in each skin and animated trap and victory previews. My Castle's Kingdom has a living village scene and four short tabs. Castle Climb and the Unlock Roadmap are winding roads from top to bottom, with a boss-battle intro. The Bestiary is a tap-to-see gallery, the Training Checklist shows the next lesson first, and the Season Pass has a tier medal, an animated bar and a swipeable reward track. Queen Amara's Court opens with a guide to what each part does. `tools/look.js` takes phone-size screenshots for checking layouts.

New in 8.18 (online Arcade): the Arcade window now has **Play a friend online**. Open a table for Treasure Hunt, Dragon's Hoard or Memory Duel, then send the 4-letter code or link (`?arcade=CODE`); your friend types the code (in the Arcade or the normal Join box) or opens the link. Turns sync live through the same `rooms/` node the battles use, so no new database rules are needed. Rematch swaps who starts, and if one player leaves the other is told. Wins pay the same gold as beating Sir Botsworth. Note: the game state lives in the shared database, so a determined player could peek at it; it's meant for friendly games.

New in 8.17 (kingdom): **My Castle → Kingdom tab**. A village grows around your castle while you are away (up to a day of catch-up): farms make food, the smithy makes iron, market stalls and villagers' taxes make gold. Seasons follow the real calendar and only change how fast crops grow (no weather in battles). Keep villagers fed and happy (happiness changes how much everything earns), hire guards so raiders don't grab your taxes, pick a tax rate, ask the royal council to vote on a law once a day, answer one council event a day, sell food and iron at the market, and open up to 3 trade roads to friends' castles for extra gold. Everything is stored with your profile.

New in 8.16 (story world): **Queen Amara’s Court** on the Play tab.
- **People**: character profiles for Wren, Queen Amara, Morvane, Ember, Master Halric and the villagers. You meet them as you climb.
- **Tales**: 3 Wren side stories and a 3-part Morvane backstory (how the Trap-Weaver began), with choices and gold rewards.
- **Ember**: raise a dragon companion through a 5-step questline, from egg to sky dragon. She flies beside your name in battle.
- **Village**: 3 villager requests a day (the same for everyone), paid in gold.
- **Music**: the Bard’s corner plays every song, including two new story themes (Morvane’s Theme, Ember’s Flight).

New in 8.15 (speed and reliability):
- **Backups**: save a backup file, restore it, or roll back to the automatic daily backup (the last 3 days are kept on the device).
- **Delete my data** (two taps): erases progress on this device and the Google save.
- **Sync conflict helper**: if this device and your Google save both have progress, you choose: combine, keep this device, or keep the Google save.
- **Install as an app** (Android/desktop prompt, iPhone instructions), **offline pack** for Play vs Computer without internet, and an **update prompt** when a new version is ready (never during a battle).
- **Network indicator** (green/amber/red dot on the home bar) and a **Retry** button on error messages.
- **Performance mode**: Auto / On / Off.
- **Gold checks**: impossible numbers in a save are put right on load.
- **Smarter computer knights**: Hard knights read your habits (if you keep picking the same kind of door, they trap it) and remember them between battles.
- **Faster start**: alone in an online room for 20 seconds? One tap adds a computer knight and starts.
- **Tidier rooms**: your old empty online room is removed, and a room left idle for 30 minutes closes itself.
- Note: true server-side checks and an always-on bot server need a paid server (Firebase Blaze/Cloud Functions). Everything here runs in the browser instead.

New in 8.14 (game extras):
- **Turn by Turn** mode: no timer. Pick your doors, tap Lock in, and the round resolves when everyone is ready.
- **Low Tide** mode: lowest gold after 8 rounds wins. Every claim adds gold, traps and skipped turns add a pile, clashes are free.
- **Training Grounds** (Play tab): 5 practice drills with gold rewards, and the **computer knight ladder** (3 wins moves you up from Easy to Normal to Hard).
- **Bestiary** and **Unlock Roadmap** (Progress tab). Tapping the next-unlock bar opens the roadmap.
- **Trophy showcase**: pin up to 3 deeds with ☆; they show on your profile chip. **6 secret deeds** stay hidden until earned.
- **Every 10th gear drop is Epic** (a Coral piece).
- **Daily treasure meter**: +50% gold on the first 100 gold each day.
- **Rewards preview** on the VS card before each battle, and **prestige titles** (Veteran → Legend) from hero prestige stars.

New in 8.13 (look and sound, part 2):
- **Animated portraits**: every hero has their own idle (the Mage glows, the Thief sways, the Engineer's wrench turns…), and the scoreboard shields flinch when trapped and jump when scoring.
- **Trapdoor falls per hero**: each hero tumbles, swirls, floats or vanishes into the pit in their own way.
- **Slow-motion trap camera**: when a trap catches you, or yours catches someone, the camera leans in, in slow motion.
- **Match overlays**: a VS card at the start of each battle and a "Match point!" card near the end.
- **Dynamic music**: drums join in as a battle gets close, and the tempo rises at match point.
- **Ambience** (Settings): soft rain or castle wind with crackling torches.

New in 8.12 (look and sound, part 1):
- **Animated logo**: the title shimmers, settles in, and the trapdoor lid flaps.
- **Parallax home**: the castle wall and torchlight drift as you tilt your phone or move the mouse.
- **Animated skies per hall** in battle: sunset beams (Great Hall), dripping murk (Dungeon), moon and stars (Tower Ring), drifting clouds (Moat). No weather effects.
- **Wax-seal buttons** that stamp when pressed, and **page transitions** between screens.
- **Winter festival**: in December the doors wear snow caps and snow falls in battle.
- **Soft button clicks** (switch off in Settings › Advanced) and a new **Castle Piano** menu track, the default for new players.

New in 8.11 (easier to use):
- **Pause menu** (⏸ in battle, or P / Space): against the computer the clock really stops, with a 3-2-1 when you resume. Leaving needs two taps.
- **Keyboard shortcuts**: 1–9 doors, C claim, T trap, A power, U ultimate, R same mode again, ? help. Listed in How to Play.
- **One-thumb mode** and **Compact / Comfy layout** in Settings.
- **Breadcrumbs** at the top of every window (Home › Kingdom › …).
- **Next unlock bar** on the Play tab: what opens at your next level and how much XP is left.
- **Coach and tips** after each battle, based on how you played.
- **Smart defaults**: brand-new knights start against Easy computer knights. Friendlier empty screens that point you to what fills them.

New in 8.10:
- **Arcade** (Play tab): three quick sister games against Sir Botsworth, each paying gold for a win.
  - ⛏️ **Treasure Hunt**: take turns digging a 5x5 field. Each dig says hot, warm or cold. First to find the chest wins.
  - 🐉 **Dragon's Hoard**: push your luck. Open doors to grow a pile of gold, then bank it before you wake a dragon. First to 30 wins.
  - 🎭 **Memory Duel**: flip two doors a turn to find pairs. A pair means you go again. Most pairs wins.

New in 8.9:
- **Simple mode** (Settings): bigger buttons and fewer extras, great for young players.
- **Settings tabs**: Simple (sound, music, vibration, sign-in) and Advanced (volumes, themes, music tracks, alerts).
- **Notification centre** (🔔 on the home bar): gifts, invites, new friends, level-ups, gear drops and daily deals, with an unread count.
- **Red dots** on the Kingdom tab, Shop and Gear when something is new.
- **Phone back button** closes the open window instead of leaving the game.
- **⚡ Same mode again** after a battle: straight back into the same mode (no vote when it's just you vs the computer).
- **Animated mode guides**: tap the ? on any mode card to watch how it plays.

New in 8.8:
- **🌫️ Fog of War** (level 4): fog hides the gold on half the doors every round.
- **👑 Escort the King** (level 5): the King walks to a neighbouring door each round. Claim his door safely to escort him (+4 gold). Escort him 3 times, or reach 25 gold, to win. Traps on his door make great ambushes.
- **🏰 Siege** (level 8): everyone together storms the Enemy Castle. Smash its walls (gold you claim) before its archers hoard 30 gold.

New in 8.7:
- **Gear & Crafting** (Kingdom): helm, armor and ring slots. Gear only boosts what you earn after a battle (gold, XP, a chance of gems), never the battle itself, so it stays fair.
- **5 gear sets** (Squire, Ranger, Coral, Weaver, Dragon): wear all 3 pieces of a set for a bonus. **Auto-equip best** picks the strongest combination.
- **Gem upgrades** up to level 5, **gear drops** on about 1 in 4 wins, **boss materials** from Castle Climb chapters 2 to 4 for **crafting** Epic, Mythic and Legendary sets, **sell spares** for gems, and **gift gear to friends**.
- **Shop sort and filter** (cheapest, rarest, not owned, affordable), and every gem purchase now asks for a second tap.

New in 8.6:
- **3 new heroes**: 🌿 **Druid** (🍃 Creeping Vines: rivals who claim next to you lose 2 gold to you; level 9), 🥷 **Assassin** (🌑 Shadow Trap: traps hidden from Vigil and Scout, and catches cost 2 more; level 10) and 🔧 **Engineer** (🗼 Trap Turret: your trap also covers a door next to it; level 11).
- **Power cooldown bar**: the power button fills up and says how many rounds are left.
- **Saved loadouts**: 3 slots on the My Hero page (hero, look, dance, trap effect), swapped in one tap.
- **Prestige**: a hero at the top level can start again at level 1 for a ⭐ and 50 gems.
- **Hero animations**: heroes bob gently in menus, and players slide in at the start of a battle.

New in 8.5:
- **Story choices**: four moments in the story ask you to show mercy or be tough (tough choices pay gold). Morvane's defeat ends one of two ways: the Kind Knight or the Iron Knight.
- **Comic panels**: every story scene shows a comic-style panel, with a stamped BOSS / FINAL BOSS entrance.
- **Boss battles got harder**: bosses taunt you between rounds, go into a rage (two traps every round) on their last heart, bring minions (1 heart each; you only need to knock out the boss), and the final bosses fight across 3 boards in 3 phases.
- **Chapter 4: The Dragon's Mountain** (floors 19 to 23), ending with the Dragon Mother (7 hearts; you get 4).

New in 8.4:
- **One-tap Google sign-in**: a "Continue with Google" button. The sign-in code is fetched ahead of time so the Google window opens straight away, returning players are signed in automatically, and the sign-in card leaves the home page once you're signed in.
- **Story mode**: Castle Climb now tells a real story. Morvane the Trap-Weaver stole Queen Amara's crown; Wren the lantern sprite guides you. Every floor has an opening scene and an ending scene (📖 replays them).
- **Chapter 3: The Weaver's Spire** (floors 14 to 18).
- **Hand-drawn icons**: 57 custom drawings (tabs, menus, heroes, powers, modes, story characters) replace the phone's emoji. They live in one SVG sprite inside index.html, built by `python3 tools/icons.py`. Add `?emoji=1` to the address to see the old emoji.
- **Hardcore boss battles** (floors 8, 13 and 14 to 18): you and each boss have hearts. Each trap that catches you costs a heart; knock out every boss to win. Morvane has 5 hearts and sets two traps every round.

New in 8.3:
- **Smaller download**: the game now loads minified files (`*.min.js`, `style.min.css`), about 40% smaller. After editing `app.js`, `game-logic.js`, `net.js` or `style.css`, rebuild with `npm i -D terser csso` (once) then `node tools/build.js`.
- **Slow internet mode**: on data saver or 2G/3G, fancy fonts are skipped and the lighter look turns on.
- **Auto-reconnect**: a banner shows when the connection drops, and the game reconnects by itself when you come back to the tab or the internet returns.
- **Invite alerts** (Settings, signed in): a phone notification when a friend invites you while the game is open in the background.
- **Cloud save time**: the Account card shows when your progress was last saved to your Google account.

New in 8.2:
- **2 new heroes**: 🦇 **Necromancer** (🪦 Soul Drain: when your trap catches a rival, you take the gold they lose; level 7) and 🦁 **Paladin** (🌟 Holy Aegis: traps can't hurt your claim this round; level 8).
- **Ultimate** 🌩️ (level 8, not in Classic): charges one notch per round; when full, a safe claim pays triple.
- **Talents** (My Hero page, gold): ⏩ Swift Power (power every 3 rounds, hero Lv 3) and 💪 Mighty Power (+1 gold when you use it and claim safely, hero Lv 6).
- **Card upgrades** (gold): Shield+, Scout+ (shows every trap), Double Trap+ (+1 per catch), Gold Rush+ (triple).
- **Hero stories and hero emotes**: a short story per hero on the My Hero page, and one shout per hero in the emoji bar.
- **New modes**: ❤️ **Hardcore** (one trap and you're out; last one standing or first to 20; level 7) and 🥊 **Duel Arena** (1 vs 1 on a fresh 3×3 board each round; level 6).
- **Castle Climb Chapter 2: The Sunken Keep**: 5 new floors (9 to 13) with hazards and the new heroes as bosses.

New in 8.1:
- **💎 Gems**: a second currency for rare items. Earn 10 per level-up (and 10 for the tutorial), 3 per finished daily quest, and 5 every 5 season-pass tiers.
- **Rarities**: Common, Rare, Epic, Mythic and Legendary items with coloured frames. New: Jade, Crystal and Sunforged doors; Gold Burst, Shadow Smoke and Starfall trapdoor effects; Ninja, Vampire Lord and High King hero looks.
- **Daily shop**: the Shop opens on ⭐ Daily: 4 deals (one per shelf), 30% off, new every day.
- **New victory dances**: Balloons, Sky Lanterns, Meteor Shower and Phoenix Rising.
- **Magic doors** (not in Classic; they open with your level, and the host's level decides which appear): 🔰 Ward (traps don't work), 💫 Teleport (jump to a random door), ⛓️ Chain (two linked doors, claim one and get both), 🥶 Frostbite (pays, but you sit out next round), 🎭 Trickster (claim it while behind to swap gold with the leader).

New in 8.0 (stage 1):
- **Classic is pure skill**: no power cards and no hero powers. The battle screen then shows only the board, CLAIM/TRAP and the emoji button.
- **Powers open with levels**: Knight's power and the Shield card at level 2; Thief and Scout at 3; Mage and Double Trap at 4; Archer and Gold Rush at 5; Alchemist at 6. A level-up window lists exactly what each new level gives, with icons.
- **Kingdom → My Hero**: pick your hero and look once; it comes with you to every battle. The room screen shows your hero with a "Change" button instead of a row of hero buttons.
- **Kingdom → Powers Book**: every card, hero power, special door, event and hazard, each with its own icon, and which level opens it.
- New icons so no two powers look alike: Knight 🤺 (power 🔦), Thief 🗡️ (💸), Mage 🔮 (🧊), Archer 🏹 (🎯), Alchemist ⚗️ (🧪); cards 🛡️ Shield, 🔭 Scout, 🪤 Double Trap, ✨ Gold Rush.

New in 7.2:
- **Level up to open modes**: new players start with **Classic** only. Every battle gives XP (at least 25), and the tutorial gives 25, so levels come quickly: Quick and Speed Blitz at level 2, Sudden Death and Best of 3 at 3, Chaos and Capture the Flag at 4, Marathon and Battle Royale at 5, Boss Raid and Teams at 6, Tournament at 7. Players from older versions get XP credit for the battles they already played. The Progress tab shows your level and what opens next.
- **Gold unlocks**: halls (100–200), events (100–150) and hazards (120–150) are bought once with gold, in the room you host. Tap a locked option to see the price, tap again to buy. "All hazards" needs all three.
- **Weather removed.**
- **New logo**: a castle with an open trapdoor full of gold, and a "Castle Edition" ribbon.
- **Longer tutorial**: 5 short hands-on lessons (claim and trap, watch out for traps, clash, crown and ? doors, power cards).
- **Sign-in reminder**: after the tutorial, a card on the Play tab asks players to sign in with Google so their progress is saved.
- Tests: add `&all=1` to a `?local=1` URL to open every mode and option (test builds only).

New in 7.1:
- **3 new modes**: ⏱️ **Speed Blitz** (3-second rounds, first to 15), 🚩 **Capture the Flag** (every knight has a flag door in their colour. Claim 2 rival flags, or reach 30 gold, to win. Trap your own flag to guard it), 🔥 **Battle Royale** (the outer ring of the board closes every 3 rounds; the richest knight when it's nearly gone wins, and a tie goes to a duel).
- **Hazards** (room host picks in the lobby: off, bombs, lava, ghost, or all): 💣 claim the bomb for +3 and the doors around it blow away (−2 to anyone on them); 🌋 lava spreads one door per round and blocks doors; 👻 a ghost drifts around taking 1 gold from each door it visits, and its own door pays nothing.
- **2 new heroes**: 🏹 **Archer** (Long Shot: claim a second door from afar) and ⚗️ **Alchemist** (Transmute: works by itself; if you step on a trap it turns into gold).
- **Hero skins**: Viking, Samurai and Pirate looks in the Shop's Heroes tab. They show in rooms, the battle bar and your profile card.
- **Friends leaderboard**: wins, season XP and castle size, in the Friends tab.
- **Google sign-in (optional)**: Settings → "Keep progress with Google" saves your progress to your Google account so it follows you to other devices. Needs a one-time Firebase setup (see "Google sign-in" below).

New in 7.0:
- **New menu**: the home screen has four tabs at the bottom: **Play** (play the computer, make or join a room, Castle Climb, today's quest), **Kingdom** (castle, shop, banner), **Progress** (season pass, trophies, training checklist, profile card) and **Friends**. Your rank, gold, settings and help sit in the top bar.
- **Hands-on tutorial**: new players see a big "Learn to play" card on the Play tab. It's a 1-minute guided round against Sir Tutor that pays 50 gold. Once it's done, the card goes away and "Replay the tutorial" moves to Settings.
- **Simpler help**: the ? window is now short topics you tap open, one at a time.
- **Plain English**: the old "thee/thou" wording is gone.
- **Faster**: quicker screen changes, and a service worker caches the game so repeat visits load instantly and Play vs Computer works offline.

New in 6.1:
- **My Castle**: spend gold to build up six parts (walls, keep, towers, banners, garden, moat) from a wooden hut to a marble palace. Friends can visit it with the 🏰 button in their friends list, even when you are offline.
- **Season Pass**: free for everyone, 30 tiers, a new season every month. Every battle earns season XP; tiers pay gold, and tiers 10, 20 and 30 give Ice Doors, Fireworks and the Dragon Flight dance.
- **Hero levels**: each hero levels up as you play it (up to level 10). Levels 3, 6 and 10 unlock a bronze, silver and golden aura that everyone sees in the room.
- **Trophy Hall**: thy records, hero levels and 32 trophies in one place.
- **Profile card**: a picture of thy crest, title and best stats, ready to share or save (Armory or Trophy Hall).
- **Themes**: Dark, Light and a festive Holiday theme with snow, in ⚙️ Settings.

New in 6.0:
- **Boss Raid** mode: every knight in the room (up to 4) teams up against a giant computer boss that sets two traps every round. Drain its HP before it hoards 25 gold.
- **Sudden-death duel**: if a match ends in a tie, the tied knights face off on a tiny 3x3 hall, one door each. The best claim wins.
- **Weather** (the host picks it in the room, or Random): Fog hides the gold on half the doors until the reveal, Rain makes claims slip onto a neighbouring door now and then, and Storms shuffle the gold between rounds.
- **Squire's Training**: a 12-lesson quest on the home screen that teaches every feature, with a gentle practice battle against Old Sir Tutor and on-screen tips. Each lesson pays 10 gold, plus a 50 gold bonus at the end.

New in 5.0:
- **Calmer sound**: five soothing music pieces to pick from in ⚙️ Settings (or shuffle them), separate volume sliders for music and effects, softer effects, and only one sound at a time: a big moment quiets the small ones and the music dips under it.
- **Stickers**: from the 😀 button, throw a tomato, egg, rose, cheese or star at a rival. It flies across the screen and splats on their shield. Computer knights sometimes throw one back when you trap them.
- **Easier friends**: "Send my link" shares a friend link (opening it makes you friends on both sides), adding a code now adds you back automatically, online friends are listed first, and knights you just fought appear with a one-tap ＋ Add. If the database rules are wrong, the Friends window says so and offers the full rules to copy.
- **Link preview**: sharing the game link in WhatsApp or Messenger shows a picture card with the title.
- **Polish**: play buttons come first on the home screen, a name is picked for you if you leave it empty, messages appear at the top instead of covering buttons, livelier screen and window animations, and lighter effects on older phones.

New in 4.1:
- **Team Battle** (exactly 4 knights): 2 vs 2, Azure vs Crimson by seat order, shared gold, first team to 40. Your teammate's traps never spring on you, Pickpocket never robs a teammate, and a private 🛡 team chat has quick calls plus "ping a door".
- **Castle Climb**: a single-player story campaign of 8 floors, each with a boss who has its own trap habits (the Gatekeeper always traps his richest door, the Rat King only claims cheap ones, and so on) and its own hall and event. Win to unlock the next floor and earn 1 to 3 stars.
- **The Merchant (shop)**: every match pays gold (thy score, plus 10 for a win, plus 15 per new Castle Climb star). Spend it on door skins, trapdoor effects (embers, sparkles, bubbles) and victory dances (coin rain, fireworks, a dragon flight) that everyone sees when you win.
- **Friends**: each knight has a 6-letter friend code. Add friends by code (or tap ＋ beside a player in the lobby), see who is online and in which room, join them with one tap, or invite them into your room. Needs the two extra Firebase rules below (presence and invites).

New in 4.0:
- **Music and sound**: a looping lute tune (faster with war drums in battle), creaking trapdoors, clinking coins, a crowd cheer on wins. ⚙️ Settings toggles sound effects, music and vibration.
- **Vibration** on taps, traps, falling doors, the dragon, and wins (Android phones; iPhones don't allow web vibration).
- **Halls (maps)** picked by the host: Great Hall, Dungeon (stone pillars), Tower Ring, Moat & Bridges.
- **Hero classes** picked by each knight: Knight (Vigil: see a rival's trap), Thief (Pickpocket: a safe claim also steals 3 gold from the richest rival), Mage (Frost: freeze a door for everyone this round). Each is ready again 4 rounds after use.
- **Weekly events** (rotate every Monday, host can switch off or pick another): Dragon's Lair (claim the dragon's door −5, trap it +3), Gold Moon (+1 on every door), Winterfest (two doors freeze each round).
- **Tournament** mode: rooms now seat up to 8. With more than 4 knights the battle is always a Tournament: a 1v1 bracket (bouts to 15), computer knights fill the empty slots, bot-vs-bot bouts are settled instantly, and everyone else watches the live bout.
- **Spectators**: joining a room mid-battle (or a full room) makes you a watcher; "Take a seat" joins the next battle.
- **Replays**: after a match, Watch replay plays it back round by round; Share replay makes a link (the whole match is packed into the link, nothing is stored on a server).
- New deeds: Grand Champion, Dragonslayer, Light Fingers.

No database rule changes are needed for 4.0.

New in 3.2:
- **Two new modes** in the vote: **Chaos Hall** (8 mystery doors per hall and a treasure chest every round) and **Marathon** (first to 40, cards every 2 rounds).
- **Daily quest** on the home screen (same for everyone each day, e.g. "Catch 4 knights in thy traps"), with a day streak. 3 days in a row earns the Devoted deed.
- **Chronicle of the battle**: a line chart of everyone's gold, round by round, on the result screen.
- **First-game tips**: a guide bubble walks new players through claim, trap and falling doors in their first two rounds.
- 3 new deeds (Master of Chaos, Marathoner, Devoted), 19 in all.

No database rule changes are needed for 3.2.

New in 3.1:
- **Computer skill**: Easy, Normal or Hard, picked in the room. Hard knights learn whether you go for the richest doors (or trap them) and play around it.
- **Gold Rush card**: a safe claim pays double that round.
- **Deeds**: 16 achievements (claim a chest, catch 2 knights at once, win after trailing by 10, beat a Hard computer…) shown in the Armory. 4, 8 and 12 deeds unlock the Key, Flame and Sun crests.
- **Close to victory**: a knight within 5 gold of winning glows on the scoreboard and everyone gets a warning.
- **Match highlights** on the result screen: trap master, biggest haul, longest streak.
- The screen stays awake during a battle, and the game can be installed to the home screen (web app manifest + icons).
- Bot names fit on small phones in the lobby.

No database rule changes are needed for 3.1.

New in 3.0:
- **2 to 4 players** (6×6 hall for 3-4 players). Any player's trap hits anyone who claims it.
- **Play vs Computer**: runs fully in the browser, no internet needed. Hosts can also add computer knights to online rooms.
- **Mode vote** after everyone is ready: Classic (25), Quick Skirmish (15), Sudden Death (traps cost 6), Best of 3 (games to 15). Majority wins, a tie is picked at random among the tied modes (shown as a spinning wheel).
- **Special doors**: crown (double), treasure chest (10 gold, one round only), mystery "?" (−2 to +8), and one hidden cursed door per hall (pays negative).
- **Power-up cards** every 3rd round (hold 3, play 1 per round): Shield, Scout, Double Trap.
- **Progression** saved in the browser: titles from Squire to King, plus banner colors and crests unlocked by wins (the Armory on the home screen).
- Longer rounds (9 s), hold-to-trap, ripples, flag and spike animations, score count-ups, card dealing, emote popover, ranked results.
- Layout sizes the board to the space left on screen (container queries), and switches to board-left / controls-right when a phone is held sideways.

Plain HTML, CSS and JS. No build step. Multiplayer runs on Firebase Realtime Database through the CDN SDK.

## Files

| File | What it does |
|---|---|
| `index.html` | All screens, the How to Play and Connection check dialogs, and the startup error reporter (runs before everything else) |
| `style.css` | Medieval castle theme, animations, mobile hardening |
| `app.js` | **Firebase config placeholders at the top**, plus lobby, host-authoritative game loop, UI and Web Audio sounds |
| `net.js` | Small database wrapper with two backends: Firebase, or local two-tab mode |
| `game-logic.js` | Pure rules (board, scoring, win check), shared by the browser and the tests |
| `manifest.webmanifest`, `icon-192.png`, `icon-512.png` | Lets phones install the game to the home screen |
| `tests/` | Node unit tests for the rules, plus Playwright browser tests at phone sizes |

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
    },
    "presence": {
      "$fc": {
        ".read": true,
        ".write": true
      }
    },
    "invites": {
      "$fc": {
        ".read": true,
        ".write": true
      }
    },
    "profiles": {
      "$uid": {
        ".read": "auth != null && auth.uid === $uid",
        ".write": "auth != null && auth.uid === $uid"
      }
    },
    "recovery": {
      "$code": {
        ".read": true,
        ".write": true,
        ".validate": "$code.matches(/^[A-HJ-NP-Z2-9]{10}$/) && (!newData.exists() || (newData.hasChildren(['p', 'at']) && newData.child('p').isString() && newData.child('p').val().length < 200000))"
      }
    },
    "errors": {
      "$id": {
        ".write": "!data.exists()",
        ".validate": "newData.hasChildren(['m', 't']) && newData.child('m').isString() && newData.child('m').val().length <= 300 && (!newData.child('s').exists() || newData.child('s').val().length <= 500)"
      }
    }
  }
}
```

The same rules are in `database.rules.json`. They cover everything the game uses: battle rooms and Arcade tables (`rooms`), timed moves (`moves`), the friends list (`presence`, `invites`) and Google saves (`profiles`).

### Google sign-in (optional, 7.1)

1. Firebase console → **Build → Authentication** → **Get started**.
2. **Sign-in method** tab → **Google** → turn on **Enable**, pick a support email → **Save**.
3. **Settings** tab → **Authorized domains** → **Add domain** → `raiyano.github.io` (or wherever you host).
4. The `profiles` rule below is already part of the full rules above (and `database.rules.json`):

```json
    "profiles": {
      "$uid": {
        ".read": "auth != null && auth.uid === $uid",
        ".write": "auth != null && auth.uid === $uid"
      }
    }
```

Each player can only read and write their own saved progress. Without this setup the game works exactly as before; the sign-in button just shows an error.

`presence` and `invites` (added in 4.1) power the friends list. Without them the rest of the game still works, and the Friends window shows these rules.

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

- Board ("hall"): 5×5. Each door is a random 1 to 5 gold. The hall stays the same between rounds.
- Every door that was claimed (including clashes) or trapped falls away after the reveal and can't be picked again. When fewer than 7 doors are left standing, a fresh hall is built.
- Each round one standing door is the golden crown door, worth double.
- Hot streak: the 3rd safe claim in a row, and every one after it, earns +1. A trap, a clash, or no claim resets the streak.
- Claim and trap must be different tiles. Tapping your claimed tile in TRAP mode moves the trap there and clears the claim, and vice versa. Tap a selection again to clear it.
- A clash (same claim) is 0 for both, even if one of you trapped that tile.
- Scores can go negative.
- If both players pass 25 in the same round, the higher score wins. An exact tie keeps going (sudden death).
- On the result screen, **Traps Sprung** counts how many times your trap caught your opponent. **Traps Hit** counts how many times you walked into theirs.
- **Rematch** can be tapped by either player. It resets scores and starts a fresh board straight away.

## Troubleshooting

- Any error (a missing file, a blocked script, a database refusal) pops up a red box at the bottom with **Copy details**. Paste that text to whoever is helping you.
- **Connection check** (link at the bottom of the home screen) tests each step: game files, Firebase library, database address, live connection, read and write.
- Brave: if the Firebase library or connection fails, tap the lion icon in the address bar and turn Shields off for the site.
- After uploading new files, GitHub Pages can take a minute or two to update. The version number at the bottom of the home screen shows which version is live.

## Tests

```bash
node --test tests/logic.test.js         # rules: scoring, traps, clash, win, room codes

# Two-player browser run (local mode): needs Playwright + Chrome
npx http-server -p 8766 -s -c-1 . &
node tests/e2e.js                       # (uses ?local=1) 2 players, solo vs 3 bots, Best of 3, landscape
node tests/e2e-v70.js                   # 7.0: tab menu, tutorial, help topics
node tests/e2e-v71.js                   # 7.1: new modes, hazards, Archer, hero skins, leaderboard
node tests/e2e-v72.js                   # 7.2: level locks, gold unlocks, no weather
node tests/e2e-v80.js                   # 8.0: My Hero, Powers Book, no powers in Classic, level-up window
node tests/e2e-v81.js                   # 8.1: gems, rarities, daily shop, magic doors
node tests/e2e-v82.js                   # 8.2: new heroes, talents, Hardcore, Duel Arena
node tests/e2e-v817.js                  # 8.17: kingdom: taxes, feeding, buildings, council, laws, market, trade roads
node tests/e2e-v818.js                  # 8.18: online Arcade duels: host, join by code, turns, rematch, leaving
node tests/e2e-v815.js                  # 8.15: backups, restore, perf, offline, sync helper, gold checks, delete
node tests/e2e-v814.js                  # 8.14: turn mode, low tide, training, bestiary, roadmap, showcase
node tests/e2e-v813.js                  # 8.13: portraits, hero falls, slow-mo, overlays, music, ambience
node tests/e2e-v812.js                  # 8.12: logo, seals, soft clicks, piano, parallax, skies, winter
node tests/e2e-v811.js                  # 8.11: pause, shortcuts, one-thumb, compact, breadcrumbs, next unlock
node tests/e2e-v810.js                  # 8.10: the Arcade (Treasure Hunt, Dragon's Hoard, Memory Duel)
node tests/e2e-v89.js                   # 8.9: simple mode, settings tabs, notifications, back button, guides, same-mode rematch
node tests/e2e-v88.js                   # 8.8: fog of war, escort the king, siege
node tests/e2e-v87.js                   # 8.7: gear, sets, upgrades, crafting, shop tools
node tests/e2e-v86.js                   # 8.6: new heroes, loadouts, prestige, power button
node tests/e2e-v85.js                   # 8.5: story choices, endings, minions, phases, rage, chapter 4
node tests/e2e-v84.js                   # 8.4: story scenes, boss hearts, chapter 3, sign-in card
node tests/e2e-v83.js                   # 8.3: minified files, reconnect banner, alerts row, slow-net mode
node tests/e2e-v61.js                   # 6.1: castle, season pass, hero levels, trophies, profile card, themes
node tests/e2e-v60.js                   # 6.0: Boss Raid, duel, weather, training quest
node tests/e2e-v50.js                   # 5.0: music tracks, stickers, friend links, link preview
node tests/e2e-v41.js                   # 4.1: Castle Climb, shop + skins, friends + invites, Team Battle
node tests/e2e-v40.js                   # 4.0: heroes, halls, events, replays, 8-seat tournament, watchers
node tests/e2e-v32.js                   # 3.2: 6-mode vote, Chaos Hall, tips, chronicle, daily quest
node tests/e2e-v31.js                   # 3.1: skill levels, Gold Rush, deeds, highlights (iPhone SE + Pixel 7)
```

## Mobile notes

- `touch-action: manipulation` is set on everything, and `gesturestart` and multi-touch `touchmove` are blocked. Together these stop double-tap zoom and pinch zoom, including on iOS Safari, which ignores `user-scalable=no`.
- Inputs use a 16 px font so iOS doesn't zoom in when you focus them.
- The layout uses `100dvh` and safe-area insets, so the board fits under the iPhone notch and above the home bar without scrolling. This was tested at 320×568, 390×844 and 412×915.
- Audio is unlocked on the first tap, which is an iOS requirement. All sounds are synthesized with the Web Audio API.
