# Sephral’s Tavern Games: Manual

## The tavern

Open the tavern from the token controls on the left (mug icon), with the mug below the chat log or with the button of a tavern chat message. Foundry ignores the token controls while no scene is shown, so in theater of the mind the mug in the chat is the way in. It shows while the chat tab is open in the sidebar. The tables are on the left, the chosen table on the right. Everyone sees every table and can watch. The gear in the title bar opens the tavern settings.

* **New table:** pick the game and an opponent. The dialog shows the guide of the chosen game. Against a regular the game starts right away (games for more players with two seats). *Wait for other players* opens the table and posts an invitation in the chat. Whoever clicks *Join* sits down.
* **More seats:** Pig, liar's dice, Mia, ship, captain and crew and darts take two to four players, the drinking contest two to six, twenty-one one to four. Arm wrestling is for two. The host can invite regulars to free seats (not at twenty-one) and starts the game with *Start*.
* **Your turn:** the line under the title says whose turn it is. When the tavern is closed and your turn comes, a notification tells you.
* **Buttons:** the players at a table see the buttons of the game (roll, hold, take, card, bid and so on), greyed out while it is somebody else's turn. Spectators and whoever left the table see the board without buttons.
* **Play again:** after a game, *Play again* starts a new round with the same seats. In games for two, the other one begins.
* **Guide:** every game has a short guide in the tongue of old. It shows while a table waits, the scroll next to the game's name shows it during the game.
* **Leave:** leaving a waiting table frees the seat (the host takes the table away). Leaving a running game loses it. In the games for more players (Pig, liar's dice, Mia, ship, captain and crew, darts, the drinking contest, twenty-one) the others play on without whoever left, as long as another player sits at the table or anybody still plays against the house (twenty-one). A regular never plays on alone. *Play again* leaves out whoever left.
* **Take the table away:** the host or the GM removes a table.

## The suggestion for the break

The tavern can suggest a game when the table takes a break, so that games get played that nobody thought of.

* **When:** the GM pauses the game, or clicks *Suggest a game* above the tables in the tavern (the button shows what is suggested while an offer runs, with *Take it back*). A pause brings a suggestion at most every ten minutes, only while a player is online, and only if the GM switched the setting *Suggestion for the break* on (it is off by default). The button always works.
* **What:** one game from the games on offer. A game nobody started yet in this world comes first, then the least played, never the same game twice in a row unless it is the only one. With one player online only games a regular can play are suggested, with company any game for two or more.
* **Who sees it:** the players, in a small window with the game, *Join in* and *Not now*. The GM sees no window. A player who sits at a table gets none. It stays for ten minutes (counted on each screen) or until the GM takes it back, switches the game off or the player says *Not now*. A player who joins later sees an offer that still runs.
* **One click:** the first click opens a table and sits the player down. Alone at the tavern the regular Old Bertram sits down too and the game starts at once. With company the table waits, the window of the others says who already sits there, and their click sits them down: a game for two then starts, a game for more players waits for the host to press *Start*. No invitation appears in the chat, the suggestion is the invitation.
* **The first game of a newcomer:** whoever has not finished a game in this world yet sees two lines above the board (how a turn works, and how the game is won). They end with the first finished game of that player and do not come back.

## The tavern before the session

Players who wait for the GM can already sit down in the tavern.

* **Arriving at a paused game:** a player who connects while the game is paused and a GM is online gets the same suggestion as a pause brings. A player gets it once until the game is resumed, nobody gets a second one while one runs (they see the running one), and the ten minute pause between suggestions holds. It follows the setting *Suggestion for the break*: off means no suggestion, also for arrivals. After *Not now* or joining, a reload does not bring it back (kept in the browser session).
* **The GM's switch:** under *Suggest a game* in the tavern the GM chooses how to open it (GM only). *Open the tavern until the session starts* works while the game is paused. It shows every connected player, and every player who joins later, a small note with *To the tavern* and *Not now*. The note closes for everyone when the GM resumes the game or clicks *Close it*, and ends by itself after eight hours. It stays away for a player who sits at a table, waved it away, or sees a suggestion at that moment. The switch does not depend on the setting *Suggestion for the break*.
* **Open for good:** *Open the tavern for good* keeps it open for the players until the GM clicks *Close the tavern*, also while the game runs, after a resume and in later sessions (no eight hour end). A GM has to be online. The players see a small lit dot and the tooltip *Tavern open* on the tavern's buttons (the tool in the token controls and the button in the chat controls) and get the note once per browser session, at the first login or when the GM opens it. Without a GM online there is no dot and the tavern window shows its note that no GM is online. The state is stored in the world setting `lobby` as `{id, at, mode}` (`session` or `permanent`, older entries count as `session`).
* **Tips:** the tavern window shows a quiet *Did you know?* line with one tip about a feature this browser has not used yet (the setting *Show tips* of the module turns it off).

## Watching

Everybody can watch a running table, and the tavern says so.

* **In the list:** a running table shows an eye and *Watch* to everyone who does not sit there, and the number of watchers.
* **Watcher view:** whoever does not sit at a running table sees the line *You are watching.* with three cheer buttons, and under the seats the line *Spectators: Anna, Ben*, also for the players at the table. Hidden things stay hidden: the dice under the cups at liar's dice and Mia and the dealer's second card at twenty-one are never in the stored table and only the GM's client answers a player who sits there (checked in the live suite).
* **Presence:** which table each user watches is not written to the world. Every client announces it over the module socket, repeats it every 15 seconds, says goodbye when it stops or goes offline, and a new window asks everybody with a hello. Entries older than 45 seconds are dropped (`scripts/watch.mjs`, pure rules in `scripts/spectator-rules.mjs`).
* **Cheers:** *Applause*, *Wow* and *Cheers* show a short bubble on the felt for about three seconds for everyone who views that table, no chat message. One cheer per user every four seconds, checked on the receiving side too, and only a watcher of a running table counts. The GM setting *Spectators may cheer* (on by default) switches the buttons off.
* **Invitation:** while the game is paused, a GM is online and *Suggestion for the break* is on, a player who sits nowhere gets a quiet note when a table with players starts: *Anna and Ben are playing Pig.* with *Watch* and *Not now*. Once per table and player (remembered for the browser session), never while the suggestion or the note of the open tavern shows.

## The games

| Game | Players | Rules |
| --- | --- | --- |
| Tic-tac-toe | 2 | Three in a row on a board of three by three. X begins |
| Four in a row | 2 | Discs fall to the lowest free place of a column. Four in a row in any direction |
| Nine men's morris | 2 | Nine men each: place them, then move them along the lines. A mill (three in a row) takes a man of the other player, men in a mill are safe while others stand free. With three men left they jump. Fewer than three men or no move loses. 60 moves without a man taken are a draw. White begins: click a point to place, click a man and then a point to move |
| The matchstick game | 2 | 15 matches, take one to three in turn. Whoever takes the last match loses |
| Pig | 2 to 4 | Roll a die as often as you like and add the pips, or hold to bank them. A one loses the turn. First to the goal (setting, 50 by default). The table names who rolled the one, and a line under the goal tells how the last turn ended: the rolls and the banked sum, or the rolls up to the one |
| Ship, captain and crew | 2 to 4 | Three throws of five dice. A six (ship), a five (captain) and a four (crew) are set aside in this order. Once all three are aboard, the other two dice are the cargo: throw them again or keep them. Everyone has one turn, the richest cargo wins, equal cargo shares the win. A line tells how the last turn ended: the cargo and its dice, or no crew found |
| Liar's dice | 2 to 4 | Five dice each under a cup, everyone sees only their own. Bid how many dice of one face lie on the whole table, always higher than before (more dice, or as many of a higher face), or call the last bid a lie. The cups are lifted: when the bid holds the caller loses a die, else the bidder. The loser begins the next round. The last one with dice wins. A dimmed box below shows the lifted cups of the round before, with the bid and its face in one sentence. It is marked as the last round and folds to one line once the new round has its first bid, a click opens it again |
| Mia | 2 to 4 | Two dice under a cup, and a bluff. Whoever is up shakes the dice, looks at them alone and announces a value that beats the announcement before, true or not. Values from low to high: the mixed throws by their higher die (31, 32, 41 up to 65), the pairs (11 to 66), and 21, the Mia, on top. The next player believes it, shakes their own dice and announces something higher, or calls the lie. The cup is lifted: when the dice are worth at least what was announced, the caller loses a life, else the announcer. A real Mia costs the caller two lives. Nothing beats a Mia, so the next player has to call. Three lives each, the loser opens the next round, the last one with lives wins. A dimmed box shows the lifted cup of the round before |
| Twenty-one | 1 to 4 | Against the house. Aces count 1 or 11, faces 10. The dealer draws to 17. Closer to 21 without going over wins, the same total is a tie |
| Arm wrestling | 2 | A contest of strength, see [Contests with character stats](#contests-with-character-stats). Both roll every round, the higher total pushes the marker towards the other end of a track of nine places |
| Drinking contest | 2 to 6 | A contest of toughness. Everyone still at the table rolls every round against a difficulty that rises, two failures and you are out |
| Darts | 2 to 4 | A contest of aim. Three throws a turn, three rounds, the highest total wins |

## Contests with character stats

Arm wrestling, the drinking contest and darts are contests: what the characters can do decides who wins. Every player rolls for their assigned character (at a table with a stake, for the character who bets), the module reads the stat from the character and shows the formula, for example *d20 + 3 Athletics*, next to each name. The dice are rolled inside the tavern by the active GM's client with Foundry's random numbers, no system roll message goes into the chat for a throw. Only the result of the game does, like at every other game. Nothing is written to a character, and nothing needs to be set up.

* **Arm wrestling** (strength): every round both roll. The higher total pushes the marker towards the other end of the track, a difference of 1 to 3 moves it one step, 4 to 7 two, more three. A great roll adds a step for the winner, a clumsy roll adds one for the other player (never more than four). A tie moves nothing. Whoever pushes the marker four steps wins. After six rounds whoever is ahead wins, a dead heat wrestles on. A round takes two clicks, one for each player.
* **Drinking contest** (toughness): every round everyone still in rolls, one after another, against a difficulty that rises with the round (9, 11, 13 and so on on a d20). Under it is a failure, two failures and you are under the table. A great roll always holds, a clumsy one always fails. The last one standing wins. If the last ones fall in the same round, the best roll of that round wins, equal rolls are a draw. A line for each round tells in a few words what happened at the table, nothing is written to the characters.
* **Darts** (aim): three throws a turn, three rounds. Each throw rolls the thrower's aim and the total decides the ring on a board drawn in the window: off the board (up to 6), outer ring 5 points (7 to 11), middle ring 10 (12 to 16), inner ring 20 (17 and more). A great roll hits the bull's eye for 50, a clumsy roll misses the board. Every dart stays on the board in the colour of its thrower. The highest total wins, bull's eyes break a tie, else it is a draw.
* **The regulars:** they bring a bonus by level, +1 for Old Bertram, +3 for Mirela the Quick and +5 for Jasper One Eye (scaled for other dice).
* **Stakes and ranking:** the contests can be played for a stake like liar's dice (one pot for the winner, the stakes go back on a draw) and count in the ranking of the evening like every game.

### Where the stats come from

| System | Strength | Toughness | Aim | Dice |
| --- | --- | --- | --- | --- |
| D&D 5e (5.3 and 6) | Athletics (`system.skills.ath.total`), else the Strength modifier | Constitution save (`system.abilities.con.save.value`), else the Constitution modifier | Dexterity modifier (`system.abilities.dex.mod`) | d20 |
| Pathfinder 2e, Starfinder 2e | Athletics (`skills.athletics.mod`), else the Strength modifier | Fortitude (`saves.fortitude.mod`), else the Constitution modifier | Dexterity modifier (`system.abilities.dex.mod`) | d20 |
| Savage Worlds | The Athletics skill die, else the Strength die | The Vigor die | The Throwing skill die, else the Agility die | The die of the trait plus the wild die, both can ace, the better counts. Characters roll the wild die, a double one is a clumsy roll |
| Crucible | Athletics (`system.skills.athletics.score`) | Fortitude (the ability bonus of Strength and Wisdom) | The ability bonus of Dexterity | 3d8 |
| Daggerheart | The Strength trait | The Strength trait | The Finesse trait | 2d12, doubles are a great roll |
| Any other system | none | none | none | d20 |

The targets are written for a d20 and scaled to the other dice, so a contest is about as hard on 3d8 or a trait die as on a d20. A character the module cannot read (a player without a character, a stat that is missing) rolls plain dice. The stats are read once when the game starts and stay in the table for the game, so a character who changes in the middle of it does not change the rolls. The self test reads the stats of one character of the world (`STG.SELFTEST.Stats` names what it could not read), so a game system update that moves a field shows up there.

**GM bonus:** the tavern settings have a field for every player, a bonus from -10 to 10 that is added to the stat in every contest and shown as *tavern bonus* in the formula. It is the way to give players of any other game system a modifier.

## The regulars

| Regular | Plays |
| --- | --- |
| Old Bertram | easy going: mostly random, but no fool |
| Mirela the Quick | sharp: takes every win and blocks every threat |
| Jasper One Eye | unbeatable: perfect play at tic-tac-toe and the matchstick game, looks five moves ahead at four in a row and three at nine men's morris, takes risks at Pig when behind, weighs the odds of every bid at liar's dice and bluffs now and then, weighs the odds of every announcement at Mia and mixes in bluffs, drops anchor at ship, captain and crew when the cargo beats the others |

Greta the innkeeper deals twenty-one.

The regulars wait a moment before each move, so everyone can follow. At Pig and at ship, captain and crew they take a little longer per roll (1.2 seconds instead of 0.9).

## The ranking of the evening

Under the list of tables the tavern shows *Tonight*: who won how many of how many games this evening, with the tavern title next to the name (and next to the seat at a table). Every finished game counts for the users who sat at the table, the regulars are not ranked. A game of twenty-one counts a win only when the player beats the house, a tie or a draw is no win. With stakes the line also tells how much a player won or lost tonight (per kind of money: purse of the game system, or chips).

* **An evening:** the games of one session. It ends when the GM clicks *New evening*, or after a break of eight hours between two games, and the ranking then starts empty.
* **Order:** most wins first, then the better balance, then fewer games played.
* **Chat:** the GM's button *Post to chat* sends the ranking of the evening as one chat message, whatever the setting *Chat messages* says.
* **Picture:** the small share button next to the heading *Tonight* (everyone who sees the ranking) opens a preview of the evening as one picture, see [The evening as a picture](#the-evening-as-a-picture).
* **Titles:** from the wins of all evenings together: Stranger (0), Familiar Face (3), Local (10), Table Master (25), Tavern Legend (50). *New evening* never takes a title away.
* **Storage:** the world setting `ranking`, written only by the active GM's client: `{session: {id, start, last, players: {userId: {name, wins, games, net}}, games: {gameId: {n, wins: {userId: number}}}}, all: {userId: {name, wins, games}}, counted: [...]}`. `net` is the money balance per kind of money, `games` counts the games played tonight and who won each (for the picture, older evenings have none), `counted` remembers the last finished games so none is counted twice. Players are told apart by user, the name shown is the one at their last game (the character's name when the user has one). The pure rules are in `scripts/games/ranking.mjs`.

## The evening as a picture

The ranking of the evening can be shared as one picture, 1080 pixels wide and drawn at twice that size: the name of the world as the tavern's name, the day, the number of players, games and wins, the players with their place (a medal for the first three), their tavern title, wins out of games played and the money won or lost, and one short line per game played tonight with the player who won it most often. At most eight players and nine games are drawn, the rest is counted in one line. The picture follows Foundry's light or dark interface, it is drawn on a canvas by the module alone and needs no network.

* **Where:** the small share button right of the heading *Tonight* in the tavern window. It opens a window with a preview and the buttons *Copy*, *Save* and *Post in chat*. Without a finished game tonight there is no button.
* **Copy:** puts the PNG on the clipboard. The browser allows that on https pages and on localhost only. On plain http (a table played over the LAN, for instance) *Copy* saves the picture as a file instead and says why, the preview window tells it up front.
* **Save:** downloads the PNG, named after the world and the day.
* **Post in chat:** uploads the PNG to `worlds/<world>/sephrals-tavern-games/images/` (on The Forge to the Assets Library) and posts it in the chat for everyone. The GM may always do that, a player only with the permission to upload files, the button is missing for everyone else.
* **Credit:** the setting *Credit on the evening picture* (world, on by default) draws the small line "made with Sephral's Tavern Games" at the bottom. Off, the picture is a little shorter.
* **Texts:** the picture speaks the module language of the user who draws it. The pure model and layout are in `scripts/share-image.mjs`, the buttons in `scripts/share-actions.mjs`.

## Settings

The gear in the tavern's title bar opens the tavern settings. The GM also finds them as *Tavern settings* in the module settings. A player sees only the module language there.

| Setting | What it does |
| --- | --- |
| Games on offer | The games a new table can be opened for (GM). Tables already running are played to the end, a game switched off has no *Play again*. With no game on offer the tavern says so and has no *New table* |
| Module language | Follow Foundry, German or English, for you |
| Chat messages | Invitations and results, only results, or none |
| Suggestion for the break | A pause suggests a game to the players (GM, off by default). The button in the tavern always works |
| Spectators may cheer | Watchers of a running table may send applause, wow or a toast (GM, on by default) |
| Goal in Pig | The score that wins a game of Pig (20 to 100) |
| Contests use character stats | Arm wrestling, the drinking contest and darts roll with the stats of the characters (GM, on by default). Off means plain dice for every player, the regulars keep their bonus. See [Contests with character stats](#contests-with-character-stats) |
| Bonus per player | A bonus for a player in every contest, shown in the tavern settings (GM, from -10 to 10, none by default) |
| Stakes | Tables of twenty-one, liar's dice, Mia and the contests can be opened with a stake in play money (GM, off by default). See [Stakes](#stakes) |
| Money for stakes | The purse of the character where the tavern knows it (D&D 5e, Pathfinder 2e, Crucible), or chips only (GM) |
| Credit on the evening picture | The small credit line at the bottom of the shared picture of the evening (GM, on by default) |
| Starting chips | The chips every player begins with when playing for chips (GM, 10 to 10000) |
| Self test | Every game plays a round against itself (GM) |
| Save debug file | One file for bug reports about all of Sephral’s modules (GM). See [Debug file](#debug-file) |

## Stakes

Twenty-one, liar's dice, Mia and the three contests can be played for play money. The GM switches *Stakes* on in the tavern settings, it is off by default and nothing changes at the tables until then. With stakes on, the dialog for a new table has a stake row for these games (empty or 0 plays for honor).

* **Where the money comes from:** the purse of the character a player bets with. D&D 5e pays from `system.currency` (the smallest coins first, change in gold, silver and copper, platinum and electrum stay), Pathfinder 2e from the coins of the character's inventory, Crucible from `system.currency` (one number, counted in copper). Other systems, and every world where the GM sets *Money for stakes* to chips, play with chips: the tavern keeps a balance per user in a hidden world setting (starting stack in the settings, 100 by default) and writes nothing to character sheets. A stake is typed in gold pieces (decimals allowed, 0.5 is five silver) or in chips.
* **Who may bet:** the player names the character (their own is taken without asking, a player with several is asked). It must be owned by the player and able to pay. The check runs when the table opens or the player joins, and again when the game starts. Nobody pays when somebody cannot: the start fails with the name of the player who cannot afford it.
* **When money moves:** the stakes of all players go into escrow when the game starts (at twenty-one: before the deal). The payout happens when the game ends. A rematch takes new stakes. A table taken away in the middle of a game returns the stakes. Only the active GM's client writes money.
* **Twenty-one:** every player bets against the house. A win pays 1:1, a natural (21 with the first two cards) 3:2 rounded down, a tie returns the stake, a loss goes to the house. A player who leaves the hand loses the stake.
* **Liar's dice, Mia and the contests:** everyone puts the stake into the pot, and so does every regular at the table, whom the house stakes. The winner takes the pot, a regular who wins keeps it for the house. If nobody wins the stakes go back.
* **On the table:** the stake (at liar's dice the pot too) and the player's own purse show under the line with the turn. The result line says who won or lost how much, or who took the pot. The chat card of the result has the same line.

## Module tools

When Sephral's modules bring more than two tools, one button in the token controls on the left collects them: *Sephral’s Module Tools* (grid icon). A click opens a small window that lists every tool by name, sorted into categories. With many modules it has a tab for each category, a search and the tools used last. It only shows what this user may use.

The star behind a name keeps a tool in the bar, right below the button, and another click takes it out again. Every user decides this for themselves. Until then a few tools are chosen. Switches that show a state, for example a running recording, always stay in the bar, and so do the buttons of all other modules.

Arrow keys move through the list, Enter opens a tool and Escape closes the window. With one or two tools there is no such button, and the modules keep their own buttons in the bar.

## Debug file

For bug reports, the GM saves one file about all of Sephral’s modules in this world: `Save debug file` in the module settings, or `Save Debug File (Sephral’s Modules)` in the context menu of a chat message. It holds the versions of Foundry, the system and the active modules, the settings of the modules and what they recorded, for the tavern the tables in short (game, status, round, whose turn and who sits there), the games on offer and the GM who runs the tables. Hidden dice and the dealer's face down card never go into it. Macros call `game.modules.get("sephrals-tavern-games").api.saveDebugFile()`.

It starts with a short summary and also lists where the world runs, the errors and warnings of the session from every source and the core and system settings the module depends on. The file contains chat text, whispers and error messages. Check it before you share it.

## Sephral’s Modules

The first button in the module settings, *Sephral’s Modules* (GMs only), opens one window for all of Sephral's modules in the world: the version, self test, settings, manual and demo video of each, a button that switches on an installed module that is off (Foundry then reloads the world for everyone), and the debug file. Below, *More from Sephral* lists other modules that fit the game system of the world, shown only after a click, each with its demo video and an *Install* button. Foundry installs modules only on its setup screen, so the button copies the module's link (manifest URL) and shows the steps with a short clip. When the GM launches the world again, the window opens once with the new module and its *Enable* button. The list is part of the module. Only a video you start is loaded, from the module page on GitHub. If the GM agreed to the usage statistics, the window also counts how it is used: opened, the other modules shown, a video or install link of one of them, a module installed or switched on from it. It never records which module.

## Usage statistics

The module can take part in a small usage report shared by all of Sephral’s modules. Nothing is counted or sent until the GM agrees: shortly after the world starts, the active GM is asked, and the question comes back at every start until there is an answer. The answer counts for all of Sephral’s modules in the world. *Share usage statistics* in the module settings turns the report on or off at any time, and *Manage statistics* below it shows what the report contains right now.

With the GM’s consent only the active GM’s browser counts, and it sends at most one report a day. The counts are kept in a hidden world setting, so all browsers and computers of the GM count together, and turning the statistics off deletes them. A copy of a world gets its own world ID. The question lists everything the report contains, from the Foundry version to a random world ID. For Tavern Games it holds:

* on how many of the last 30 days the module was used
* how often each game is started (one number per game)
* how often the GM makes a suggestion for the break and how often a player takes one up
* how often the GM opens the tavern before the session (`lobbyOpen`), how often an arrival brings a suggestion (`breakArrival`) and how often a player goes to the tavern from the note (`lobbyJoin`), how often the GM opens it for good (`lobbyPermanent`), how often a user starts to watch a table (`spectateStart`), a cheer is sent (`cheerSent`), the invitation to watch is shown (`watchOfferShown`) and taken up (`watchOfferJoin`)
* how often the ranking of the evening is looked at (once per browser session, never who or what it shows)
* how often the picture of the evening is copied, saved or posted in the chat (three numbers, never the picture)
* how often a table is opened with a stake and how often a stake is paid out (two numbers, never an amount)
* the settings *Chat messages*, *Goal in Pig*, *Suggestion for the break*, *Spectators may cheer*, *Stakes*, *Money for stakes* and *Contests use character stats* (only the chosen option)
* where errors occur in the module code: file, line, error type and whether the error arose in the module itself, in Foundry, in the game system or in another module, never the error message or the name of another module

No names, chat messages, notes, dice results or other content of the world are sent.

## How it runs

* The active GM's client runs every table. Players send their moves over the module socket. The server names the sender, so nobody can move for somebody else.
* The games switched off are kept in a world setting, so a game of a later version is on offer at once.
* The suggestion (`offer`), the number of games started per game (`played`), the players who finished their first game (`introduced`) the tavern kept open until the session starts (`lobby`) and the ranking of the evening (`ranking`, see [The ranking of the evening](#the-ranking-of-the-evening)) are world settings written by the active GM's client.
* The tables are kept in a world setting, so everyone sees the same table and a reload changes nothing. The last eight finished tables stay in the list.
* The dealer's face down card in twenty-one never leaves the GM's client until the players are done. At liar's dice nobody's dice go into the shared tables: every player asks the GM's client for their own dice. At Mia the dice under the cup are the secret: only the player who holds the cup can ask for them, and when the GM reloads, the cup is shaken again (the announcement stays, the dice are new). If the GM reloads, the cups are shaken again and everyone gets new dice for the round. If the GM reloads in the middle of a hand, a new face down card is dealt from the cards nobody has seen.
* Dice and cards use Foundry's random numbers.
* The contests keep what each seat brings in the state of the table: `profile` (the dice) and `mods` (per seat `{bonus, gm, stat, die?, wild?, wildDie?}`), chosen when the game starts by `contestMods()` in `scripts/stats.mjs` from the setting, the system adapters and the GM's bonuses (world setting `contestBonuses`, user id to number). The rules are pure files in `scripts/games/` (`contest.mjs` for the dice and the scale, `armwrestle.mjs`, `drinking.mjs`, `darts.mjs`). A system joins with an entry in `ADAPTERS` that reads the three stats of a character.
* A table with a stake carries `stake: {amount, mode, paid, payout}` in the tables setting. `amount` is in minor units (copper pieces for a purse, single chips otherwise), `mode` is the adapter that was in use (`dnd5e`, `pf2e`, `crucible`, `chips`), `paid` what every seat put into escrow, `payout` what the finished game pays (`pot`, `credits`, `net`, `paid`). The payout is marked as paid before it is credited, so a failing payment is reported to the GM instead of being paid twice. Seats of a stake table carry the `actorId` of the character that bets. The pure rules are in `scripts/games/stakes.mjs`, the system adapters in `scripts/stakes.mjs`. Another game joins the stakes with an entry in `RULES`.

## API

`game.modules.get("sephrals-tavern-games").api` offers `open({tableId})`, `settings()` (the tavern settings), `request(action, payload)` with the actions `create`, `join`, `addGuest`, `start`, `move`, `rematch`, `leave`, `close` and, for the suggestion for the break, `suggestJoin` and `suggest` and `suggestEnd` and `lobby` (GM, payload `{on, mode}`), `suggest()` and `endSuggestion()` as shortcuts for the GM, `offer()` (the suggestion running now), `tables()`, `chips(userId)` and (GM) `setChips(userId, amount)` for the chips, the `games` and `guests`, the GM requests `postRanking` and `newEvening` for the ranking, `runSelfTest()` and `saveDebugFile()` (see [Debug file](#debug-file)).

`samples()` lists sample windows with made up players and tables (every game running and finished, the suggestion for the break, the open tavern note, the tips, the questions, chat cards and the picture of the evening) for translators and testing. They are built in memory from the game rules in `scripts/games/` (`scripts/sample-tables.mjs`, `scripts/sample-windows.mjs`), save nothing and send nothing over the socket.

## Limits

* A GM has to be online for the tables.
* Stakes are for twenty-one, liar's dice, Mia and the contests only, and always play money: a game does not move items or real currency beyond the purse of the character.
* A world that runs on another game system than D&D 5e, Pathfinder 2e or Crucible plays for chips. Everything else is played for honor and bragging rights.
