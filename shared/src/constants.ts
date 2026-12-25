export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 5;
export const MAX_NAME_LENGTH = 20;
export const MAX_QUESTION_LENGTH = 200;
export const MAX_GUESS_LENGTH = 100;
export const MAX_ITEM_LENGTH = 60;
export const MIN_LIST_ITEMS = 10;
export const MAX_LIST_ITEMS = 500;
/** Raw lines accepted before dedupe/blank removal. */
export const MAX_RAW_LIST_LINES = 1000;
/** Total characters across all submitted list items. */
export const MAX_LIST_PAYLOAD_CHARS = 40_000;
export const MAX_LIST_NAME_LENGTH = 40;

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 5;

/** One per person in a room. */
export const PLAYER_COLORS = ['coral', 'sky', 'lime', 'violet', 'amber', 'pink', 'teal', 'slate'] as const;
export type PlayerColor = (typeof PLAYER_COLORS)[number];
/** The first eight are in the same order as PLAYER_COLORS: the shape each colour comes in unless somebody picks another. */
export const PIECE_SHAPES = [
  'circle', 'square', 'flower', 'triangle', 'pentagon', 'heart', 'drop', 'ghost',
  'cat', 'bunny', 'bear', 'frog', 'star', 'cloud', 'mushroom', 'toast', 'cactus', 'egg', 'monster', 'fish',
] as const;
export type PieceShape = (typeof PIECE_SHAPES)[number];
export const HATS = ['none', 'party', 'beanie', 'tophat', 'cowboy', 'propeller', 'chef', 'headphones', 'horns', 'halo', 'flower', 'bow',
  'pirate', 'wizard', 'viking', 'cap', 'duck', 'sprout', 'pan', 'candle', 'sombrero', 'snorkel', 'grad', 'cone',
] as const;
export type Hat = (typeof HATS)[number];
/** Worn on the face, together with any hat. */
export const EXTRAS = ['none', 'glasses', 'shades', 'moustache', 'monocle', 'eyepatch', 'freckles', 'blush', 'beard', 'stars'] as const;
export type Extra = (typeof EXTRAS)[number];

export const ANSWER_TIMEOUT_OPTIONS = [null, 15, 30, 45, 60] as const;
export const TURN_TIMEOUT_OPTIONS = [null, 30, 60, 90, 120] as const;

export const DEFAULT_MAX_TURNS_PER_PLAYER = 10;

// ---------- Barricade constants ----------
export const BARRICADE_MIN_PLAYERS = 2;
export const BARRICADE_MAX_PLAYERS = 4;
export const BARRICADE_GRID_SIZE_OPTIONS = [9, 11, 13] as const;
export const BARRICADE_GRID_SIZE = 11;
export const BARRICADE_CENTER = 5; // Center cell (5, 5) in 0-indexed 11x11 grid
export const BARRICADE_WALL_OPTIONS = [5, 6, 7, 8, 9, 10] as const;
export const DEFAULT_BARRICADES_PER_PLAYER = 6;
export const BARRICADE_TURN_TIMEOUT_OPTIONS = [null, 15, 30, 45, 60] as const;

/** Power tiles, laid out with 4-fold rotational symmetry so every starting side sees the same board. */
export const BARRICADE_PICKUP_KINDS = ['bricks', 'boots', 'hammer'] as const;
export const BARRICADE_BRICKS_BONUS = 2;
export const BARRICADE_PICKUP_SPOTS = [
  [{ x: 3, y: 8 }, { x: 2, y: 3 }, { x: 7, y: 2 }, { x: 8, y: 7 }],
  [{ x: 7, y: 8 }, { x: 2, y: 7 }, { x: 3, y: 2 }, { x: 8, y: 3 }],
  [{ x: 3, y: 7 }, { x: 3, y: 3 }, { x: 7, y: 3 }, { x: 7, y: 7 }],
] as const;

// ---------- Battleship constants ----------
export const BATTLESHIP_MIN_PLAYERS = 2;
export const BATTLESHIP_MAX_PLAYERS = 4;
export const BATTLESHIP_GRID_SIZE = 10;
export const BATTLESHIP_TURN_TIMEOUT_OPTIONS = [null, 15, 30, 45, 60] as const;

export interface FleetShipDef {
  id: string;
  name: string;
  size: number;
}

export const BATTLESHIP_FLEET_DEF: readonly FleetShipDef[] = [
  { id: 'carrier', name: 'Carrier', size: 5 },
  { id: 'battleship', name: 'Battleship', size: 4 },
  { id: 'cruiser', name: 'Cruiser', size: 3 },
  { id: 'submarine', name: 'Submarine', size: 3 },
  { id: 'destroyer', name: 'Destroyer', size: 2 },
] as const;

/** One-use special weapons. Each is carried by a ship and lost if that ship sinks first. */
export const BATTLESHIP_SPECIALS = [
  { kind: 'scout', shipId: 'carrier', name: 'Scout plane' },
  { kind: 'barrage', shipId: 'battleship', name: 'Barrage' },
  { kind: 'torpedo', shipId: 'submarine', name: 'Torpedo' },
] as const;

// ---------- Storychain constants ----------
export const STORYCHAIN_MIN_PLAYERS = 2;
export const STORYCHAIN_MAX_PLAYERS = 8;
export const STORYCHAIN_ROUNDS_OPTIONS = [2, 3, 5] as const;
export const STORYCHAIN_TURN_TIMEOUT_OPTIONS = [null, 30, 45, 60, 90] as const;
export const STORYCHAIN_MAX_SENTENCE_LENGTH = 280;
export const STORYCHAIN_MAX_PROMPT_LENGTH = 200;

export const STORYCHAIN_STARTER_PROMPTS = [
  'It was a rainy Tuesday night when the elevator doors opened to an ancient Aztec temple.',
  'The secret recipe for the world’s most popular soda had vanished from the vault.',
  'Captain Sterling realized the radar blip was not an asteroid, but a giant floating teapot.',
  'Nobody believed grandma when she claimed her pet parrot was a retired CIA operative.',
  'The museum guard woke up to find every portrait in the Renaissance wing winking at him.',
  'Deep beneath the subway tracks of New York, a hidden underground pizza kingdom thrived.',
  'The time machine had one glaring design flaw: it only traveled backward by forty-five minutes.',
  'At exactly midnight, every smartphone in the room simultaneously chimed with a message: "Look behind you."',
] as const;

export const STORYCHAIN_HUNT_SEC = 90;

// ---------- Dibs constants ----------
export const DIBS_MIN_PLAYERS = 2;
export const DIBS_MAX_PLAYERS = 6;
export const DIBS_ROUNDS_OPTIONS = [5, 8, 12] as const;
/** Seconds for [calling dibs, grabbing]. */
export const DIBS_PACE = {
  relaxed: { call: 30, grab: 40 },
  normal: { call: 15, grab: 20 },
  blitz: { call: 7, grab: 9 },
} as const;
/** Points a lone thief hands to the owner. */
export const DIBS_SLAP = 2;
/** A dish nobody took is worth one more next round, up to this. */
export const DIBS_MAX_VALUE = 9;
/** From this round on, one dish is served covered and a single player gets to peek. */
export const DIBS_FIRST_COVERED_ROUND = 3;
/** How long the reveal stays up: a beat, then each contested dish in turn. The client plays to the same clock. */
export const DIBS_REVEAL_BASE_MS = 2400;
export const DIBS_REVEAL_PER_DISH_MS = 1350;
export const DIBS_FOODS = [
  'pizza', 'donut', 'cake', 'sushi', 'taco', 'burger', 'dumplings', 'fries', 'pie', 'icecream', 'ramen', 'pancakes',
] as const;
export type DibsFood = (typeof DIBS_FOODS)[number];

// ---------- Rank Panic constants ----------
export const RANKPANIC_MIN_PLAYERS = 3;
export const RANKPANIC_MAX_PLAYERS = 8;
export const RANKPANIC_OPTIONS = 5;
/** Pairs put in the right order, out of 10. A coin flip gets 5, so only what's beyond that scores. */
export const RANKPANIC_PAIRS = 10;
export const RANKPANIC_LUCK = 5;
export const RANKPANIC_PERFECT_BONUS = 3;
export const RANKPANIC_TIMEOUT_OPTIONS = [null, 30, 45, 60] as const;
export const RANKPANIC_MAX_CUSTOM = 20;
export const RANKPANIC_MAX_TITLE = 80;
export const RANKPANIC_MAX_OPTION = 60;
/** The reveal goes fifth to first at this pace, then stays up so people can argue. The host can move on early. */
export const RANKPANIC_REVEAL_STEP_MS = 1300;
export const RANKPANIC_REVEAL_MS = 28_000;

// ---------- Forgery constants ----------
export const FORGERY_MIN_PLAYERS = 3;
export const FORGERY_MAX_PLAYERS = 8;
export const FORGERY_ROUNDS_OPTIONS = [3, 5, 8] as const;
export const FORGERY_LOOK_OPTIONS = [4, 6, 10] as const;
export const FORGERY_DRAW_OPTIONS = [30, 45, 75] as const;
export const FORGERY_VOTE_SEC = 60;
export const FORGERY_REVEAL_MS = 20_000;
export const FORGERY_PEEKS = 3;
export const FORGERY_PEEK_MS = 3_500;
/** Drawings live on a 1000 x 1000 grid. */
export const FORGERY_CANVAS = 1000;
export const FORGERY_INKS = ['#1d1320', '#f0563d', '#ffb01f', '#38b264', '#2fa8f5', '#8b5cf6', '#ff6fb5', '#8a5a33'] as const;
export const FORGERY_NIBS = [10, 24, 54] as const;
export const FORGERY_MAX_STROKES = 250;
/** Points across one whole drawing, after the client has thinned them out. */
export const FORGERY_MAX_POINTS = 3000;
export const FORGERY_MAX_STROKE_POINTS = 400;
/** What the odd pictures are made of. One from each. */
export const FORGERY_PARTS = {
  creature: ['cat', 'frog', 'octopus', 'penguin', 'snail', 'dinosaur', 'robot', 'ghost'],
  hat: ['top hat', 'crown', 'cowboy hat', 'chef hat', 'party hat', 'traffic cone', 'flowerpot', 'propeller cap'],
  ride: ['skateboard', 'bathtub', 'shopping trolley', 'unicycle', 'cloud', 'giant banana', 'rocket', 'armchair'],
  prop: ['cactus', 'umbrella', 'ladder', 'postbox', 'balloon', 'street lamp', 'ice cream', 'snowman'],
  sky: ['sun', 'moon', 'flying saucer', 'rainbow', 'rain cloud'],
} as const;
export const FORGERY_POINTS = { escaped: 3, caughtByVoter: 2, spottedAnyway: 1 } as const;

// ---------- Shove constants ----------
export const SHOVE_MIN_PLAYERS = 2;
export const SHOVE_MAX_PLAYERS = 8;
export const SHOVE_BOUTS_OPTIONS = [1, 3, 5] as const;
export const SHOVE_AIM_OPTIONS = [8, 12, 20] as const;
/** The table starts 1000 across, centred on (0, 0). */
export const SHOVE_TABLE = 500;
/** One a bout, in this order, then round again. */
export const SHOVE_SHAPES = ['round', 'donut', 'bumpers', 'square'] as const;
/** Milliseconds between the positions in a replay. */
export const SHOVE_FRAME_MS = 40;
/** After everything stops: a beat, the edge crumbles, another beat. */
export const SHOVE_SETTLE_MS = 1900;
export const SHOVE_BOUT_END_MS = 5500;
export const SHOVE_POINTS = { knock: 1, last: 3 } as const;

// ---------- Everything's Fine constants ----------
export const FINE_MIN_PLAYERS = 2;
export const FINE_MAX_PLAYERS = 8;
/** Survive this many dives to win. */
export const FINE_DIVES = 7;
export const FINE_HULL = 100;
export const FINE_BRIEFING_MS = 5_000;
export const FINE_BREATHER_MS = 9_000;
export const FINE_ACCUSE_MS = 20_000;
export const FINE_BRACE_MS = 4_500;
export const FINE_DIAL_MAX = 5;
/** With a stowaway aboard, the crew must get this deep to beat them. */
export const FINE_STOWAWAY_MIN_PLAYERS = 4;
export const FINE_HAZARDS = ['brace', 'octopus', 'dark', 'spin'] as const;

// ---------- Live movement (Pivot!, Hang On) ----------
/** The server moves the world this often, and tells everyone about it a little less often. */
export const LIVE_STEP_MS = 1000 / 60;
export const LIVE_FRAME_MS = 50;
/** How often a client may send its controls. */
export const LIVE_STEER_MS = 50;

// ---------- Pivot! constants ----------
export const PIVOT_MIN_PLAYERS = 1;
export const PIVOT_MAX_PLAYERS = 8;
/** Pounds. Breaking things costs money; at zero you're fired. */
export const PIVOT_DEPOSIT = 500;
/** Knocked off for running out of time, before you try that house again. */
export const PIVOT_LATE = 150;
/** A pound a second for being early, up to this. */
export const PIVOT_MAX_TIP = 60;
export const PIVOT_CELL = 60;
export const PIVOT_MOVER_R = 20;
export const PIVOT_BRIEFING_MS = 4_000;
export const PIVOT_BETWEEN_MS = 7_000;

// ---------- Hang On constants ----------
export const HANGON_MIN_PLAYERS = 1;
export const HANGON_MAX_PLAYERS = 8;
export const HANGON_CELL = 40;
export const HANGON_COLS = 20;
export const HANGON_CLIMBER_R = 17;
export const HANGON_ROPE = 150;
/** Rescues the whole team shares. */
export const HANGON_FLARES = 3;
export const HANGON_BRIEFING_MS = 4_000;
export const HANGON_RESCUE_MS = 3_500;

// ---------- Live reactions ----------
/** Faces a player's piece can pull at any time, in any game. */
export const EMOTES = ['laugh', 'wow', 'cry', 'angry', 'love', 'sus'] as const;
/** Table talk for Dibs. */
export const DIBS_LINES = { mean_it: 'I mean it.', try_me: 'Try me.', all_yours: 'All yours.', liar: 'Liar!' } as const;

/** Games the server can play a seat in. */
export const BOT_GAMES = ['pivot', 'hangon', 'shove', 'dibs', 'barricade', 'battleship'] as const;
export const BOT_NAMES = ['Biscuit', 'Pickle', 'Mochi', 'Turnip', 'Waffles', 'Noodle'] as const;

/** How long a disconnected player is waited for before the game moves on. */
export const DISCONNECT_GRACE_MS = 60_000;
/** Fixed display time for revealed answers before the turn auto-advances. */
export const REVEAL_DURATION_MS = 6_000;
/** Consecutive skipped turns before a player is flagged AFK. */
export const AFK_SKIP_THRESHOLD = 3;

/** Built-in categories (items live on the server). Ids must match server/src/game/categories.ts. */
export const CATEGORY_OPTIONS = [
  { id: 'pokemon', name: 'Pokémon' },
  { id: 'anime', name: 'Anime characters' },
  { id: 'movie-tv', name: 'Movie & TV characters' },
  { id: 'superheroes', name: 'Superheroes' },
  { id: 'celebrities', name: 'Celebrities' },
  { id: 'animals', name: 'Animals' },
  { id: 'objects', name: 'Everyday objects' },
  { id: 'video-games', name: 'Video game characters' },
] as const;
