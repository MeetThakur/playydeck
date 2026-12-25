import { z } from 'zod';
import {
  ANSWER_TIMEOUT_OPTIONS,
  BARRICADE_GRID_SIZE,
  BARRICADE_GRID_SIZE_OPTIONS,
  BARRICADE_TURN_TIMEOUT_OPTIONS,
  BARRICADE_PICKUP_KINDS,
  BATTLESHIP_GRID_SIZE,
  BATTLESHIP_TURN_TIMEOUT_OPTIONS,
  DIBS_FOODS,
  DIBS_LINES,
  EMOTES,
  EXTRAS,
  FINE_DIAL_MAX,
  FINE_HAZARDS,
  FORGERY_CANVAS,
  FORGERY_DRAW_OPTIONS,
  FORGERY_INKS,
  FORGERY_LOOK_OPTIONS,
  FORGERY_MAX_STROKE_POINTS,
  FORGERY_NIBS,
  FORGERY_PARTS,
  HATS,
  PIECE_SHAPES,
  PLAYER_COLORS,
  RANKPANIC_MAX_CUSTOM,
  RANKPANIC_MAX_OPTION,
  RANKPANIC_MAX_TITLE,
  RANKPANIC_OPTIONS,
  RANKPANIC_TIMEOUT_OPTIONS,
  SHOVE_SHAPES,
  SHOVE_TABLE,
  MAX_GUESS_LENGTH,
  MAX_ITEM_LENGTH,
  MAX_LIST_NAME_LENGTH,
  MAX_LIST_PAYLOAD_CHARS,
  MAX_NAME_LENGTH,
  MAX_QUESTION_LENGTH,
  MAX_RAW_LIST_LINES,
  STORYCHAIN_MAX_PROMPT_LENGTH,
  STORYCHAIN_MAX_SENTENCE_LENGTH,
  STORYCHAIN_ROUNDS_OPTIONS,
  STORYCHAIN_TURN_TIMEOUT_OPTIONS,
  TURN_TIMEOUT_OPTIONS,
} from './constants.js';
import {
  Answer,
  BarricadePhase,
  BattleshipPhase,
  DibsPhase,
  DibsResult,
  FinePhase,
  HangOnPhase,
  PivotPhase,
  ForgeryPhase,
  GameType,
  RankPanicPhase,
  Phase,
  RoundEndReason,
  ShovePhase,
  SkipReason,
  StorychainPhase,
  TimeoutAction,
  TimerKind,
} from './phases.js';

const values = <T extends Record<string, string>>(o: T) =>
  Object.values(o) as [T[keyof T], ...T[keyof T][]];

export const PhaseSchema = z.enum(values(Phase));
export const AnswerSchema = z.enum(values(Answer));
export const TimeoutActionSchema = z.enum(values(TimeoutAction));
export const RoundEndReasonSchema = z.enum(values(RoundEndReason));
export const SkipReasonSchema = z.enum(values(SkipReason));
export const TimerKindSchema = z.enum(values(TimerKind));
export const GameTypeSchema = z.enum(values(GameType)).default('blindspot');
export const BarricadePhaseSchema = z.enum(values(BarricadePhase));
export const BattleshipPhaseSchema = z.enum(values(BattleshipPhase));
export const StorychainPhaseSchema = z.enum(values(StorychainPhase));
export const DibsPhaseSchema = z.enum(values(DibsPhase));
export const DibsResultSchema = z.enum(values(DibsResult));
export const RankPanicPhaseSchema = z.enum(values(RankPanicPhase));
export const ForgeryPhaseSchema = z.enum(values(ForgeryPhase));
export const ShovePhaseSchema = z.enum(values(ShovePhase));
export const FinePhaseSchema = z.enum(values(FinePhase));
export const PivotPhaseSchema = z.enum(values(PivotPhase));
export const HangOnPhaseSchema = z.enum(values(HangOnPhase));
export const AnyPhaseSchema = z.union([
  PhaseSchema,
  BarricadePhaseSchema,
  BattleshipPhaseSchema,
  StorychainPhaseSchema,
  DibsPhaseSchema,
  RankPanicPhaseSchema,
  ForgeryPhaseSchema,
  ShovePhaseSchema,
  FinePhaseSchema,
  PivotPhaseSchema,
  HangOnPhaseSchema,
]);

const literalUnion = <T extends readonly (number | null)[]>(opts: T) =>
  z.union(opts.map((o) => z.literal(o)) as unknown as [z.ZodLiteral<number | null>, ...z.ZodLiteral<number | null>[]]);

const actionId = z.string().min(1).max(64);
const text = (max: number) => z.string().trim().min(1).max(max);

// ---------- Settings ----------

export const ModeSchema = z.enum(['text', 'voice']);
export type GameMode = z.infer<typeof ModeSchema>;

export const SettingsSchema = z.object({
  mode: ModeSchema.default('text'),
  maxTurnsPerPlayer: z.number().int().min(1).max(50),
  answerTimeoutSec: literalUnion(ANSWER_TIMEOUT_OPTIONS),
  turnTimeoutSec: literalUnion(TURN_TIMEOUT_OPTIONS),
  timeoutAction: TimeoutActionSchema,
});
export type Settings = z.infer<typeof SettingsSchema>;
export const SettingsPatchSchema = SettingsSchema.partial().strict();
export type SettingsPatch = z.infer<typeof SettingsPatchSchema>;

// ---------- Barricade Settings & Game Schemas ----------

export const BarricadeSettingsSchema = z.object({
  gridSize: literalUnion(BARRICADE_GRID_SIZE_OPTIONS).default(11),
  barricadesPerPlayer: z.number().int().min(5).max(10),
  turnTimeoutSec: literalUnion(BARRICADE_TURN_TIMEOUT_OPTIONS),
  powerTiles: z.boolean(),
});
export type BarricadeSettings = z.infer<typeof BarricadeSettingsSchema>;
// The patch must not inherit `.default()`s: zod 4 applies them inside `.partial()`, which silently resets omitted fields.
export const BarricadeSettingsPatchSchema = z
  .object({
    gridSize: literalUnion(BARRICADE_GRID_SIZE_OPTIONS),
    barricadesPerPlayer: z.number().int().min(5).max(10),
    turnTimeoutSec: literalUnion(BARRICADE_TURN_TIMEOUT_OPTIONS),
    powerTiles: z.boolean(),
  })
  .partial()
  .strict();
export type BarricadeSettingsPatch = z.infer<typeof BarricadeSettingsPatchSchema>;

export const DEFAULT_BARRICADE_SETTINGS: BarricadeSettings = {
  gridSize: 11,
  barricadesPerPlayer: 6,
  turnTimeoutSec: 30,
  powerTiles: true,
};

export const PositionSchema = z.object({
  x: z.number().int().min(0).max(15),
  y: z.number().int().min(0).max(15),
});
export type Position = z.infer<typeof PositionSchema>;

export const WallSchema = z.object({
  orientation: z.enum(['h', 'v']),
  x: z.number().int().min(0).max(14),
  y: z.number().int().min(0).max(14),
  placedBy: z.string().optional(),
});
export type Wall = z.infer<typeof WallSchema>;

export const BarricadePickupSchema = z.object({
  id: z.string(),
  kind: z.enum(BARRICADE_PICKUP_KINDS),
  x: z.number().int(),
  y: z.number().int(),
});
export type BarricadePickup = z.infer<typeof BarricadePickupSchema>;

export const BarricadePlayerSchema = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string(),
  connected: z.boolean(),
  isHost: z.boolean(),
  afk: z.boolean(),
  position: PositionSchema,
  startPosition: PositionSchema,
  barricadesRemaining: z.number().int(),
  wallsPlaced: z.number().int(),
  movesCount: z.number().int(),
  /** Hammers held: each breaks one wall by walking through it. */
  hammers: z.number().int(),
  score: z.number().int().default(0),
});
export type BarricadePlayer = z.infer<typeof BarricadePlayerSchema>;

export const BarricadeSnapshotSchema = z.object({
  phase: BarricadePhaseSchema,
  gridSize: z.number().int().default(BARRICADE_GRID_SIZE),
  goal: PositionSchema,
  players: z.array(BarricadePlayerSchema),
  activeId: z.string().nullable(),
  turnCount: z.number().int(),
  walls: z.array(WallSchema),
  pickups: z.array(BarricadePickupSchema),
  winnerId: z.string().nullable(),
  settings: BarricadeSettingsSchema,
  timer: z
    .object({ deadline: z.number().nullable(), paused: z.boolean() })
    .nullable(),
});
export type BarricadeSnapshot = z.infer<typeof BarricadeSnapshotSchema>;

// ---------- Battleship schemas ----------

export const BattleshipShipPlacementSchema = z.object({
  id: z.string(),
  name: z.string(),
  size: z.number().int().min(2).max(5),
  x: z.number().int().min(0).max(9),
  y: z.number().int().min(0).max(9),
  orientation: z.enum(['h', 'v']),
});
export type BattleshipShipPlacement = z.infer<typeof BattleshipShipPlacementSchema>;

export const BattleshipShotSchema = z.object({
  attackerId: z.string(),
  targetId: z.string(),
  x: z.number().int().min(0).max(9),
  y: z.number().int().min(0).max(9),
  result: z.enum(['hit', 'miss']),
  sunkShip: z.string().optional(),
  turn: z.number().int(),
});
export type BattleshipShot = z.infer<typeof BattleshipShotSchema>;

export const BattleshipSettingsSchema = z.object({
  turnTimeoutSec: literalUnion(BATTLESHIP_TURN_TIMEOUT_OPTIONS).default(30),
  extraShotOnHit: z.boolean().default(false),
  specials: z.boolean().default(true),
});
export type BattleshipSettings = z.infer<typeof BattleshipSettingsSchema>;

export const DEFAULT_BATTLESHIP_SETTINGS: BattleshipSettings = {
  turnTimeoutSec: 30,
  extraShotOnHit: false,
  specials: true,
};

// No `.default()`s here: zod 4 applies them inside `.partial()`, so toggling one setting would reset the others.
export const BattleshipSettingsPatchSchema = z
  .object({
    turnTimeoutSec: literalUnion(BATTLESHIP_TURN_TIMEOUT_OPTIONS),
    extraShotOnHit: z.boolean(),
    specials: z.boolean(),
  })
  .partial();
export type BattleshipSettingsPatch = z.infer<typeof BattleshipSettingsPatchSchema>;

export const BattleshipSpecialKindSchema = z.enum(['scout', 'barrage', 'torpedo']);
export type BattleshipSpecialKind = z.infer<typeof BattleshipSpecialKindSchema>;

/** Everything one turn did, so clients can play it back as a single volley. */
export const BattleshipVolleySchema = z.object({
  turn: z.number().int(),
  weapon: z.enum(['shot', 'scout', 'barrage', 'torpedo']),
  attackerId: z.string(),
  targetId: z.string(),
  /** In firing order. Scouting never says what it found here: only the attacker's `spotted` does. */
  cells: z.array(z.object({ x: z.number().int(), y: z.number().int(), result: z.enum(['hit', 'miss', 'scouted']) })),
  axis: z.enum(['h', 'v']).nullable(),
  sunk: z.array(z.string()),
});
export type BattleshipVolley = z.infer<typeof BattleshipVolleySchema>;

export const BattleshipPlayerSnapshotSchema = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string(),
  connected: z.boolean(),
  isHost: z.boolean(),
  afk: z.boolean(),
  ready: z.boolean(),
  alive: z.boolean(),
  score: z.number().int(),
  shipsRemaining: z.number().int(),
  sunkShips: z.array(z.string()),
  /** Revealed only for viewer's own ship during game, or for all players on GAME_OVER! */
  ships: z.array(BattleshipShipPlacementSchema).optional(),
  /** Shots fired by any opponent AT this player */
  shotsReceived: z.array(BattleshipShotSchema),
});
export type BattleshipPlayerSnapshot = z.infer<typeof BattleshipPlayerSnapshotSchema>;

export const BattleshipSnapshotSchema = z.object({
  phase: BattleshipPhaseSchema,
  gridSize: z.number().int().default(BATTLESHIP_GRID_SIZE),
  players: z.array(BattleshipPlayerSnapshotSchema),
  activeId: z.string().nullable(),
  turnCount: z.number().int(),
  winnerId: z.string().nullable(),
  settings: BattleshipSettingsSchema,
  lastShot: BattleshipShotSchema.nullable().optional(),
  lastVolley: BattleshipVolleySchema.nullable(),
  /** The viewer's own special weapons. */
  yourSpecials: z.array(z.object({ kind: BattleshipSpecialKindSchema, state: z.enum(['ready', 'used', 'lost']) })),
  /** What the viewer's scout planes saw. */
  spotted: z.array(z.object({ targetId: z.string(), x: z.number().int(), y: z.number().int(), ship: z.boolean() })),
  timer: z
    .object({ deadline: z.number().nullable(), paused: z.boolean() })
    .nullable(),
});
export type BattleshipSnapshot = z.infer<typeof BattleshipSnapshotSchema>;

// ---------- Storychain Settings & Game Schemas ----------

export const StorychainSettingsSchema = z.object({
  mode: z.enum(['open', 'pass_the_note']).default('pass_the_note'),
  roundsPerPlayer: z.union([z.literal(2), z.literal(3), z.literal(5)]).default(3),
  turnTimeoutSec: literalUnion(STORYCHAIN_TURN_TIMEOUT_OPTIONS).default(60),
  prompt: z.string().max(STORYCHAIN_MAX_PROMPT_LENGTH).default(''),
  /** Each line hides a secret word; afterwards everyone hunts for them. */
  smuggle: z.boolean().default(true),
});
export type StorychainSettings = z.infer<typeof StorychainSettingsSchema>;

export const StorychainSettingsPatchSchema = z
  .object({
    mode: z.enum(['open', 'pass_the_note']),
    roundsPerPlayer: z.union([z.literal(2), z.literal(3), z.literal(5)]),
    turnTimeoutSec: literalUnion(STORYCHAIN_TURN_TIMEOUT_OPTIONS),
    prompt: z.string().max(STORYCHAIN_MAX_PROMPT_LENGTH),
    smuggle: z.boolean(),
  })
  .partial()
  .strict();
export type StorychainSettingsPatch = z.infer<typeof StorychainSettingsPatchSchema>;

export const DEFAULT_STORYCHAIN_SETTINGS: StorychainSettings = {
  mode: 'pass_the_note',
  roundsPerPlayer: 3,
  turnTimeoutSec: 60,
  prompt: '',
  smuggle: true,
};

export const StorychainSentenceSchema = z.object({
  id: z.string(),
  turn: z.number().int(),
  authorId: z.string(),
  authorName: z.string(),
  authorColor: z.string(),
  text: z.string(),
  timestamp: z.number(),
  reactions: z.record(z.string(), z.array(z.string())).default({}),
  /** Only present in REVEAL: the smuggled word and who caught it. */
  smuggled: z.string().nullable().optional(),
  spottedBy: z.array(z.string()).optional(),
});
export type StorychainSentence = z.infer<typeof StorychainSentenceSchema>;

export const StorychainSnapshotSchema = z.object({
  gameId: z.string().optional(),
  phase: StorychainPhaseSchema,
  settings: StorychainSettingsSchema,
  currentTurnPlayerId: z.string().nullable(),
  currentRound: z.number().int(),
  totalRounds: z.number().int(),
  turnNumber: z.number().int(),
  totalTurns: z.number().int(),
  /** All visible sentences for the viewer (masked or full depending on phase and mode) */
  sentences: z.array(StorychainSentenceSchema),
  /** The last sentence written (for immediate reference in pass_the_note mode) */
  lastSentence: StorychainSentenceSchema.nullable(),
  prompt: z.string(),
  wordCount: z.number().int(),
  sentenceCount: z.number().int(),
  /** The word the viewer must hide in their line right now. */
  yourWord: z.string().nullable(),
  hunt: z
    .object({
      /** sentenceId -> index into storyTokens(text) */
      yourPicks: z.record(z.string(), z.number().int()),
      doneIds: z.array(z.string()),
    })
    .nullable(),
  /** REVEAL only, best first. */
  scores: z
    .array(z.object({ playerId: z.string(), spotted: z.number().int(), fooled: z.number().int(), total: z.number().int() }))
    .nullable(),
  timer: z
    .object({ deadline: z.number().nullable(), paused: z.boolean() })
    .nullable(),
});
export type StorychainSnapshot = z.infer<typeof StorychainSnapshotSchema>;

// ---------- Dibs ----------

export const DibsSettingsSchema = z.object({
  rounds: z.union([z.literal(5), z.literal(8), z.literal(12)]),
  pace: z.enum(['relaxed', 'normal', 'blitz']),
  coveredDish: z.boolean(),
});
export type DibsSettings = z.infer<typeof DibsSettingsSchema>;
export const DibsSettingsPatchSchema = DibsSettingsSchema.partial().strict();
export type DibsSettingsPatch = z.infer<typeof DibsSettingsPatchSchema>;
export const DEFAULT_DIBS_SETTINGS: DibsSettings = { rounds: 8, pace: 'normal', coveredDish: true };

export const DibsDishSchema = z.object({
  id: z.string(),
  food: z.enum(DIBS_FOODS),
  /** Null while covered, unless the viewer is this round's taster. */
  value: z.number().int().nullable(),
  covered: z.boolean(),
  /** Rounds it has sat there uneaten. */
  leftover: z.number().int(),
});
export type DibsDish = z.infer<typeof DibsDishSchema>;

export const DibsPlayerSchema = z.object({
  id: z.string(),
  score: z.number().int(),
  hasCalled: z.boolean(),
  /** Everyone sees calls once all are in (GRAB onwards). */
  call: z.string().nullable(),
  hasGrabbed: z.boolean(),
  /** REVEAL onwards. */
  grab: z.string().nullable(),
  /** Public track record. */
  kept: z.number().int(),
  broke: z.number().int(),
});
export type DibsPlayer = z.infer<typeof DibsPlayerSchema>;

export const DibsOutcomeSchema = z.object({
  playerId: z.string(),
  result: DibsResultSchema,
  delta: z.number().int(),
});
export type DibsOutcome = z.infer<typeof DibsOutcomeSchema>;

export const DibsSnapshotSchema = z.object({
  phase: DibsPhaseSchema,
  settings: DibsSettingsSchema,
  round: z.number().int(),
  totalRounds: z.number().int(),
  /** Last course: every value and slap counts double (values already include it). */
  lastCourse: z.boolean(),
  dishes: z.array(DibsDishSchema),
  players: z.array(DibsPlayerSchema),
  /** Who peeked under the cover this round. */
  tasterId: z.string().nullable(),
  yourCall: z.string().nullable(),
  yourGrab: z.string().nullable(),
  /** One entry per dish somebody reached for, smallest drama first. */
  reveal: z.array(z.object({ dishId: z.string(), outcomes: z.array(DibsOutcomeSchema) })).nullable(),
  winnerIds: z.array(z.string()),
  awards: z.array(z.object({ playerId: z.string(), title: z.string(), detail: z.string() })),
  timer: z.object({ deadline: z.number().nullable(), paused: z.boolean(), totalMs: z.number() }).nullable(),
});
export type DibsSnapshot = z.infer<typeof DibsSnapshotSchema>;

/** A clock with its full length, so clients can draw how much is left. */
const clock = z.object({ deadline: z.number().nullable(), paused: z.boolean(), totalMs: z.number() }).nullable();

// ---------- Rank Panic ----------

const shortText = (max: number) => z.string().trim().min(1).max(max);
export const RankPromptSchema = z.object({
  title: shortText(RANKPANIC_MAX_TITLE),
  /** What first and last place mean. */
  top: shortText(40),
  bottom: shortText(40),
  options: z.array(shortText(RANKPANIC_MAX_OPTION)).length(RANKPANIC_OPTIONS),
});
export type RankPrompt = z.infer<typeof RankPromptSchema>;

export const RankPanicSettingsSchema = z.object({
  /** How many times everybody gets ranked. */
  laps: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  timeoutSec: literalUnion(RANKPANIC_TIMEOUT_OPTIONS),
  /** The host's own prompts, played first. Only the host receives them; everyone else sees how many. */
  custom: z.array(RankPromptSchema).max(RANKPANIC_MAX_CUSTOM),
});
export type RankPanicSettings = z.infer<typeof RankPanicSettingsSchema>;
export const RankPanicSettingsPatchSchema = RankPanicSettingsSchema.partial().strict();
export type RankPanicSettingsPatch = z.infer<typeof RankPanicSettingsPatchSchema>;
export const DEFAULT_RANKPANIC_SETTINGS: RankPanicSettings = { laps: 1, timeoutSec: 60, custom: [] };

/** Indexes into prompt.options, first place first. */
export const RankOrderSchema = z
  .array(z.number().int().min(0).max(RANKPANIC_OPTIONS - 1))
  .length(RANKPANIC_OPTIONS)
  .refine((o) => new Set(o).size === RANKPANIC_OPTIONS, 'Every option needs its own place');

export const RankPanicSnapshotSchema = z.object({
  promptId: z.number().int().optional(),
  phase: RankPanicPhaseSchema,
  settings: RankPanicSettingsSchema,
  customCount: z.number().int(),
  round: z.number().int(),
  totalRounds: z.number().int(),
  /** Whose taste everyone is trying to read. */
  subjectId: z.string().nullable(),
  prompt: RankPromptSchema.nullable(),
  /** The order the cards were dealt in. */
  dealt: z.array(z.number().int()),
  players: z.array(z.object({ id: z.string(), score: z.number().int(), locked: z.boolean() })),
  /** Your latest arrangement, so a refresh loses nothing. */
  yourOrder: z.array(z.number().int()).nullable(),
  /** REVEAL only. */
  reveal: z
    .object({
      order: z.array(z.number().int()),
      guesses: z.array(z.object({ playerId: z.string(), order: z.array(z.number().int()), pairs: z.number().int(), points: z.number().int() })),
      subjectPoints: z.number().int(),
    })
    .nullable(),
  winnerIds: z.array(z.string()),
  /** GAME_OVER: how well each person read each other person, in pairs out of `of`. */
  knows: z.array(z.object({ guesserId: z.string(), subjectId: z.string(), pairs: z.number().int(), of: z.number().int() })),
  awards: z.array(z.object({ playerId: z.string(), title: z.string(), detail: z.string() })),
  timer: clock,
});
export type RankPanicSnapshot = z.infer<typeof RankPanicSnapshotSchema>;

// ---------- Forgery ----------

export const ForgeryPictureSchema = z.object({
  creature: z.enum(FORGERY_PARTS.creature),
  hat: z.enum(FORGERY_PARTS.hat),
  ride: z.enum(FORGERY_PARTS.ride),
  prop: z.enum(FORGERY_PARTS.prop),
  sky: z.enum(FORGERY_PARTS.sky),
  /** Index into FORGERY_INKS (never 0, the outline colour). */
  creatureInk: z.number().int().min(1).max(FORGERY_INKS.length - 1),
  rideInk: z.number().int().min(1).max(FORGERY_INKS.length - 1),
  /** Prop on the left instead of the right. */
  mirrored: z.boolean(),
});
export type ForgeryPicture = z.infer<typeof ForgeryPictureSchema>;

export const ForgeryStrokeSchema = z.object({
  ink: z.number().int().min(0).max(FORGERY_INKS.length - 1),
  nib: z.number().int().min(0).max(FORGERY_NIBS.length - 1),
  /** x0, y0, x1, y1, ... on the FORGERY_CANVAS grid. */
  points: z
    .array(z.number().int().min(0).max(FORGERY_CANVAS))
    .min(2)
    .max(FORGERY_MAX_STROKE_POINTS * 2)
    .refine((p) => p.length % 2 === 0, 'Points come in pairs'),
});
export type ForgeryStroke = z.infer<typeof ForgeryStrokeSchema>;

export const ForgerySettingsSchema = z.object({
  rounds: z.union([z.literal(3), z.literal(5), z.literal(8)]),
  lookSec: z.union([z.literal(4), z.literal(6), z.literal(10)]),
  drawSec: z.union([z.literal(30), z.literal(45), z.literal(75)]),
});
export type ForgerySettings = z.infer<typeof ForgerySettingsSchema>;
export const ForgerySettingsPatchSchema = ForgerySettingsSchema.partial().strict();
export type ForgerySettingsPatch = z.infer<typeof ForgerySettingsPatchSchema>;
export const DEFAULT_FORGERY_SETTINGS: ForgerySettings = { rounds: 5, lookSec: 6, drawSec: 45 };

export const ForgerySnapshotSchema = z.object({
  phase: ForgeryPhaseSchema,
  settings: ForgerySettingsSchema,
  round: z.number().int(),
  totalRounds: z.number().int(),
  youAreForger: z.boolean(),
  /** LOOK: only for those who may look. REVEAL: for everyone. Otherwise null: you have to remember. */
  picture: ForgeryPictureSchema.nullable(),
  players: z.array(
    z.object({
      id: z.string(),
      score: z.number().int(),
      /** Finished drawing, or has voted, depending on the phase. */
      done: z.boolean(),
      /** VOTE and REVEAL. */
      drawing: z.array(ForgeryStrokeSchema).nullable(),
    }),
  ),
  /** Your own strokes, so a refresh loses nothing. */
  yourDrawing: z.array(ForgeryStrokeSchema),
  /** DRAW: how often somebody has looked over your shoulder this round. Never says who. */
  timesPeekedAt: z.number().int(),
  /** The forger's tools. Null for everybody else. */
  peeking: z
    .object({
      left: z.number().int(),
      /** The last look they took, as it was at that moment. */
      last: z.object({ id: z.number().int(), targetId: z.string(), drawing: z.array(ForgeryStrokeSchema), until: z.number() }).nullable(),
    })
    .nullable(),
  yourVote: z.string().nullable(),
  reveal: z
    .object({
      forgerId: z.string(),
      caught: z.boolean(),
      players: z.array(z.object({ id: z.string(), name: z.string(), color: z.string(), drawing: z.array(ForgeryStrokeSchema) })).optional(),
      votes: z.array(z.object({ voterId: z.string(), suspectId: z.string() })),
      points: z.array(z.object({ playerId: z.string(), delta: z.number().int() })),
      peekedAt: z.array(z.string()),
    })
    .nullable(),
  winnerIds: z.array(z.string()),
  awards: z.array(z.object({ playerId: z.string(), title: z.string(), detail: z.string() })),
  timer: clock,
});
export type ForgerySnapshot = z.infer<typeof ForgerySnapshotSchema>;

// ---------- Shove ----------

export const ShoveSettingsSchema = z.object({
  bouts: z.union([z.literal(1), z.literal(3), z.literal(5)]),
  aimSec: z.union([z.literal(8), z.literal(12), z.literal(20)]),
});
export type ShoveSettings = z.infer<typeof ShoveSettingsSchema>;
export const ShoveSettingsPatchSchema = ShoveSettingsSchema.partial().strict();
export type ShoveSettingsPatch = z.infer<typeof ShoveSettingsPatchSchema>;
export const DEFAULT_SHOVE_SETTINGS: ShoveSettings = { bouts: 3, aimSec: 12 };

/** `size` is the radius, or half the side of a square. `hole` is the radius of a donut's middle. */
export const ShoveTableSchema = z.object({
  shape: z.enum(SHOVE_SHAPES),
  size: z.number(),
  hole: z.number(),
  bumpers: z.array(z.object({ x: z.number(), y: z.number(), r: z.number() })),
});
export type ShoveTable = z.infer<typeof ShoveTableSchema>;

/** Degrees clockwise from "right" (as on screen, where y points down), and strength in percent. 0 stays put. */
export const ShoveAimSchema = z.object({ angle: z.number().int().min(0).max(359), power: z.number().int().min(0).max(100) });
export type ShoveAim = z.infer<typeof ShoveAimSchema>;
const spot = z.object({ x: z.number(), y: z.number() });

/** One launch, already worked out by the server. Clients just play it back. */
export const ShoveReplaySchema = z.object({
  id: z.number().int(),
  /** Player ids, in the order used by `frames`. */
  ids: z.array(z.string()),
  aims: z.array(ShoveAimSchema),
  /** Every SHOVE_FRAME_MS: x0, y0, x1, y1, ... rounded. Somebody who has fallen stays where they went over. */
  frames: z.array(z.array(z.number().int())),
  moments: z.array(
    z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('hit'), at: z.number(), a: z.string(), b: z.string(), x: z.number(), y: z.number(), force: z.number() }),
      z.object({ kind: z.literal('bumper'), at: z.number(), a: z.string(), x: z.number(), y: z.number(), force: z.number() }),
      z.object({ kind: z.literal('banana'), at: z.number(), a: z.string(), bananaId: z.string(), x: z.number(), y: z.number() }),
      /** `by` is whoever touched them last, unless nobody did. `crumbled`: the edge gave way under them afterwards. */
      z.object({ kind: z.literal('fall'), at: z.number(), a: z.string(), by: z.string().nullable(), x: z.number(), y: z.number(), crumbled: z.boolean() }),
    ]),
  ),
  bananas: z.array(z.object({ id: z.string(), by: z.string(), x: z.number(), y: z.number() })),
  /** When the last piece stops, in ms. The edge crumbles after this. */
  stillAt: z.number(),
});
export type ShoveReplay = z.infer<typeof ShoveReplaySchema>;

export const ShoveSnapshotSchema = z.object({
  phase: ShovePhaseSchema,
  settings: ShoveSettingsSchema,
  bout: z.number().int(),
  totalBouts: z.number().int(),
  turn: z.number().int(),
  table: ShoveTableSchema,
  /** What will be left after this launch. During LAUNCH: what is left. */
  nextTable: ShoveTableSchema,
  pieceR: z.number(),
  players: z.array(
    z.object({ id: z.string(), x: z.number(), y: z.number(), alive: z.boolean(), score: z.number().int(), knocks: z.number().int(), locked: z.boolean() }),
  ),
  /** Still lying there from earlier turns. New ones stay secret until the launch. */
  bananas: z.array(z.object({ id: z.string(), by: z.string(), x: z.number(), y: z.number() })),
  yourAim: ShoveAimSchema.nullable(),
  yourBanana: spot.nullable(),
  replay: ShoveReplaySchema.nullable(),
  /** BOUT_END: last one(s) standing. */
  boutWinnerIds: z.array(z.string()),
  winnerIds: z.array(z.string()),
  awards: z.array(z.object({ playerId: z.string(), title: z.string(), detail: z.string() })),
  timer: clock,
});
export type ShoveSnapshot = z.infer<typeof ShoveSnapshotSchema>;

// ---------- Everything's Fine ----------

export const FineSettingsSchema = z.object({
  level: z.enum(['calm', 'normal', 'panic']),
  /** One of the crew secretly wants the submarine to sink. Needs 4 or more. */
  stowaway: z.boolean(),
});
export type FineSettings = z.infer<typeof FineSettingsSchema>;
export const FineSettingsPatchSchema = FineSettingsSchema.partial().strict();
export type FineSettingsPatch = z.infer<typeof FineSettingsPatchSchema>;
export const DEFAULT_FINE_SETTINGS: FineSettings = { level: 'normal', stowaway: false };

export const FineControlSchema = z.object({
  id: z.string(),
  kind: z.enum(['button', 'switch', 'dial']),
  /** "Soup Valve" */
  name: z.string(),
  /** Buttons only: what you do to it. "Tickle" */
  verb: z.string(),
  /** switch: 0 or 1. dial: 0 to FINE_DIAL_MAX. button: always 0. */
  value: z.number().int(),
});
export type FineControl = z.infer<typeof FineControlSchema>;

/** Somebody has to do this, and usually it isn't you. */
export const FineOrderSchema = z.object({
  id: z.string(),
  kind: z.enum(['button', 'switch', 'dial']),
  name: z.string(),
  verb: z.string(),
  target: z.number().int(),
  deadline: z.number(),
  totalMs: z.number(),
});
export type FineOrder = z.infer<typeof FineOrderSchema>;

export const FineSnapshotSchema = z.object({
  phase: FinePhaseSchema,
  settings: FineSettingsSchema,
  dive: z.number().int(),
  totalDives: z.number().int(),
  /** 0 to 100. At 0 you all go down. */
  hull: z.number(),
  done: z.number().int(),
  goal: z.number().int(),
  yourControls: z.array(FineControlSchema),
  yourOrder: FineOrderSchema.nullable(),
  /** How the reader's last order ended, for a flourish. */
  yourLast: z.object({ id: z.string(), ok: z.boolean() }).nullable(),
  /** Everything has stopped until enough of the crew is back. */
  waiting: z.boolean(),
  hazard: z
    .object({ id: z.number().int(), kind: z.enum(FINE_HAZARDS), until: z.number(), totalMs: z.number(), braced: z.array(z.string()) })
    .nullable(),
  players: z.array(z.object({ id: z.string(), done: z.number().int(), missed: z.number().int(), fumbles: z.number().int(), accused: z.boolean() })),
  /** BREATHER: what happened on the last dive. */
  report: z.object({ done: z.number().int(), missed: z.number().int(), repaired: z.number() }).nullable(),
  youAreStowaway: z.boolean(),
  sabotageReady: z.boolean(),
  /** Known to all once unmasked, or when it is over. */
  stowawayId: z.string().nullable(),
  yourSuspect: z.string().nullable(),
  /** The result of the last vote. */
  verdict: z.object({ suspectId: z.string().nullable(), right: z.boolean() }).nullable(),
  survived: z.boolean(),
  winnerIds: z.array(z.string()),
  awards: z.array(z.object({ playerId: z.string(), title: z.string(), detail: z.string() })),
  timer: clock,
});
export type FineSnapshot = z.infer<typeof FineSnapshotSchema>;

// ---------- Live games: Pivot! and Hang On ----------
// The snapshot carries what changes rarely. Movement arrives separately, many times a second, as `live` frames (see live.ts).

const award = z.object({ playerId: z.string(), title: z.string(), detail: z.string() });

export const PivotSettingsSchema = z.object({ level: z.enum(['careful', 'normal', 'rush']) });
export type PivotSettings = z.infer<typeof PivotSettingsSchema>;
export const PivotSettingsPatchSchema = PivotSettingsSchema.partial().strict();
export type PivotSettingsPatch = z.infer<typeof PivotSettingsPatchSchema>;
export const DEFAULT_PIVOT_SETTINGS: PivotSettings = { level: 'normal' };

const rect = z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() });
export const PivotLevelSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** World units. PIVOT_CELL to a grid square. */
  w: z.number(),
  h: z.number(),
  walls: z.array(rect),
  /** Slippery patches. */
  wet: z.array(rect),
  /** Where the furniture has to end up. */
  goal: rect,
  item: z.enum(['sofa', 'piano', 'bed', 'cake', 'grandad']),
  /** Half-extents. */
  hw: z.number(),
  hh: z.number(),
  breakables: z.array(z.object({ id: z.number().int(), kind: z.enum(['vase', 'plant', 'lamp', 'telly']), x: z.number(), y: z.number(), r: z.number(), price: z.number() })),
  cats: z.number().int(),
});
export type PivotLevel = z.infer<typeof PivotLevelSchema>;
export const PivotSnapshotSchema = z.object({
  phase: PivotPhaseSchema,
  settings: PivotSettingsSchema,
  job: z.number().int(),
  totalJobs: z.number().int(),
  level: PivotLevelSchema.nullable(),
  /** Everyone carrying, in the order used by live frames. */
  movers: z.array(z.string()),
  deposit: z.number(),
  /** Already in pieces, by breakable id. */
  broken: z.array(z.number().int()),
  /** DELIVERED: how the last job went. */
  receipt: z.object({ seconds: z.number(), damage: z.number(), tip: z.number() }).nullable(),
  delivered: z.number().int(),
  why: z.enum(['time', 'fired']).nullable(),
  winnerIds: z.array(z.string()),
  awards: z.array(award),
  timer: clock,
});
export type PivotSnapshot = z.infer<typeof PivotSnapshotSchema>;

export const HangOnSettingsSchema = z.object({ level: z.enum(['breezy', 'normal', 'blizzard']) });
export type HangOnSettings = z.infer<typeof HangOnSettingsSchema>;
export const HangOnSettingsPatchSchema = HangOnSettingsSchema.partial().strict();
export type HangOnSettingsPatch = z.infer<typeof HangOnSettingsPatchSchema>;
export const DEFAULT_HANGON_SETTINGS: HangOnSettings = { level: 'normal' };

export const HangOnSnapshotSchema = z.object({
  phase: HangOnPhaseSchema,
  settings: HangOnSettingsSchema,
  /** One string per row, top row first: '#' rock you can climb, '.' bare ice nobody can grip, '=' ledge, 'C' camp, '~' ledge that crumbles, 'G' ledge with a goat, 'T' summit. */
  mountain: z.array(z.string()),
  /** Everyone on the rope, top to bottom, in the order used by live frames. */
  climbers: z.array(z.string()),
  /** Row of the last camp everybody reached; null before the first. */
  camp: z.number().int().nullable(),
  /** Ledges that have given way since you set off, as [column, row]. */
  crumbled: z.array(z.tuple([z.number().int(), z.number().int()])),
  flares: z.number().int(),
  /** Metres. */
  height: z.number(),
  summit: z.number(),
  /** Best height this room has reached. */
  best: z.number(),
  reachedTop: z.boolean(),
  seconds: z.number(),
  winnerIds: z.array(z.string()),
  awards: z.array(award),
  timer: clock,
});
export type HangOnSnapshot = z.infer<typeof HangOnSnapshotSchema>;

// ---------- Lists ----------

export const ListSelectionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('category'), id: z.string().min(1).max(40) }),
  z.object({
    kind: z.literal('custom'),
    name: z.string().trim().min(1).max(MAX_LIST_NAME_LENGTH),
    items: z.array(z.string().max(MAX_ITEM_LENGTH)).max(MAX_RAW_LIST_LINES),
  }),
]).superRefine((v, ctx) => {
  if (v.kind === 'custom') {
    const total = v.items.reduce((n, s) => n + s.length, 0);
    if (total > MAX_LIST_PAYLOAD_CHARS) {
      ctx.addIssue({ code: 'custom', message: 'List is too large' });
    }
  }
});
export type ListSelection = z.infer<typeof ListSelectionSchema>;

// ---------- Client -> server events ----------

const displayName = z.string().trim().min(1).max(MAX_NAME_LENGTH);
const roomCode = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{4,8}$/);

/** How somebody's piece looks. The colour is a wish: another player may already have it. */
export const LookSchema = z.object({
  color: z.enum(PLAYER_COLORS),
  shape: z.enum(PIECE_SHAPES),
  hat: z.enum(HATS),
  extra: z.enum(EXTRAS).default('none'),
});
export type Look = z.infer<typeof LookSchema>;

export const CreateRoomSchema = z.object({
  actionId,
  look: LookSchema.optional(),
  name: displayName,
  gameType: GameTypeSchema.optional(),
});
export const JoinRoomSchema = z.object({ actionId, roomCode, name: displayName, look: LookSchema.optional() });
export const SetLookSchema = z.object({ actionId, look: LookSchema });
export const ResumeSessionSchema = z.object({
  actionId,
  roomCode,
  reconnectToken: z.string().min(16).max(128),
});
export const UpdateRoomSettingsSchema = z.object({
  actionId,
  settings: SettingsPatchSchema.optional(),
  list: ListSelectionSchema.optional(),
});
export const UpdateBarricadeSettingsSchema = z.object({
  actionId,
  settings: BarricadeSettingsPatchSchema,
});
export const BarricadeMoveSchema = z.object({
  actionId,
  x: z.number().int().min(0).max(14),
  y: z.number().int().min(0).max(14),
});
export const BarricadePlaceWallSchema = z.object({
  actionId,
  orientation: z.enum(['h', 'v']),
  x: z.number().int().min(0).max(13),
  y: z.number().int().min(0).max(13),
});
export const UpdateBattleshipSettingsSchema = z.object({
  actionId,
  settings: BattleshipSettingsPatchSchema,
});
export const BattleshipPlaceShipsSchema = z.object({
  actionId,
  ships: z.array(BattleshipShipPlacementSchema).min(1).max(5),
});
export const BattleshipFireSchema = z.object({
  actionId,
  targetId: z.string().min(1).max(64),
  x: z.number().int().min(0).max(9),
  y: z.number().int().min(0).max(9),
});
export const UpdateStorychainSettingsSchema = z.object({
  actionId,
  settings: StorychainSettingsPatchSchema,
});
export const StorychainSubmitSentenceSchema = z.object({
  actionId,
  text: text(STORYCHAIN_MAX_SENTENCE_LENGTH),
});
export const StorychainReactSchema = z.object({
  actionId,
  sentenceId: z.string(),
  emoji: z.string().min(1).max(16),
});
export const BattleshipSpecialSchema = z.object({
  actionId,
  targetId: z.string().min(1).max(64),
  kind: BattleshipSpecialKindSchema,
  x: z.number().int().min(0).max(9),
  y: z.number().int().min(0).max(9),
  /** Torpedo only: 'h' runs along row y from the left, 'v' down column x from the top. */
  axis: z.enum(['h', 'v']).optional(),
});
export const StorychainAccuseSchema = z.object({
  actionId,
  sentenceId: z.string().min(1).max(64),
  /** Null takes the accusation back. */
  tokenIndex: z.number().int().min(0).max(300).nullable(),
});
export const StorychainDoneHuntingSchema = z.object({ actionId });
export const UpdateDibsSettingsSchema = z.object({ actionId, settings: DibsSettingsPatchSchema });
export const DibsCallSchema = z.object({ actionId, dishId: z.string().min(1).max(32) });
export const DibsGrabSchema = z.object({ actionId, dishId: z.string().min(1).max(32) });
/** Host only: skip the rest of a results screen. */
export const NextRoundSchema = z.object({ actionId });
export const UpdateRankPanicSettingsSchema = z.object({ actionId, settings: RankPanicSettingsPatchSchema });
/** Sent on every drop (`locked: false`) and once when done. */
export const RankPanicOrderSchema = z.object({ actionId, promptId: z.number().int().positive(), order: RankOrderSchema, locked: z.boolean() });
export const UpdateForgerySettingsSchema = z.object({ actionId, settings: ForgerySettingsPatchSchema });
export const ForgeryStrokeEventSchema = z.object({ actionId, stroke: ForgeryStrokeSchema });
export const ForgeryUndoSchema = z.object({ actionId });
export const ForgeryClearSchema = z.object({ actionId });
export const ForgeryDoneSchema = z.object({ actionId, done: z.boolean() });
export const ForgeryPeekSchema = z.object({ actionId, targetId: z.string().min(1).max(64) });
export const ForgeryVoteSchema = z.object({ actionId, suspectId: z.string().min(1).max(64) });
export const UpdateShoveSettingsSchema = z.object({ actionId, settings: ShoveSettingsPatchSchema });
export const ShoveAimEventSchema = z.object({ actionId, aim: ShoveAimSchema, locked: z.boolean() });
const onTable = z.number().int().min(-SHOVE_TABLE).max(SHOVE_TABLE);
export const ShoveBananaSchema = z.object({ actionId, x: onTable, y: onTable });
export const UpdateFineSettingsSchema = z.object({ actionId, settings: FineSettingsPatchSchema });
export const FineUseSchema = z.object({ actionId, controlId: z.string().min(1).max(32), value: z.number().int().min(0).max(FINE_DIAL_MAX) });
export const FineBraceSchema = z.object({ actionId });
export const FineSabotageSchema = z.object({ actionId });
export const FineAccuseSchema = z.object({ actionId, suspectId: z.string().min(1).max(64).nullable() });
export const UpdatePivotSettingsSchema = z.object({ actionId, settings: PivotSettingsPatchSchema });
export const UpdateHangOnSettingsSchema = z.object({ actionId, settings: HangOnSettingsPatchSchema });
/** Thumbstick position in percent, y pointing down, and the one button. No actionId: only the latest matters. */
export const SteerSchema = z.object({ x: z.number().int().min(-100).max(100), y: z.number().int().min(-100).max(100), hold: z.boolean() });
export type Steer = z.infer<typeof SteerSchema>;
export const EmoteIdSchema = z.enum([...EMOTES, ...(Object.keys(DIBS_LINES) as (keyof typeof DIBS_LINES)[])]);
export type EmoteId = z.infer<typeof EmoteIdSchema>;
export const SendEmoteSchema = z.object({ actionId, emote: EmoteIdSchema });
export const ChangeGameSchema = z.object({ actionId, gameType: z.enum(values(GameType)) });
export const AddBotSchema = z.object({ actionId });
export const StartGameSchema = z.object({ actionId });
export const SubmitQuestionSchema = z.object({
  actionId,
  text: z.string().trim().min(1).max(MAX_QUESTION_LENGTH).default('(Voice question)'),
});
export const SubmitAnswerSchema = z.object({ actionId, answer: AnswerSchema });
export const SubmitGuessSchema = z.object({ actionId, text: text(MAX_GUESS_LENGTH) });
export const NextTurnSchema = z.object({ actionId });
export const RestartRoundSchema = z.object({ actionId });
export const ReturnToLobbySchema = z.object({ actionId });
export const LeaveRoomSchema = z.object({ actionId });
export const KickPlayerSchema = z.object({ actionId, playerId: z.string().min(1).max(64) });
export const EndRoundSchema = z.object({ actionId, confirm: z.literal(true) });
export const SkipAnswerSchema = z.object({
  actionId,
  /** Omit to skip every missing answer. */
  playerId: z.string().min(1).max(64).optional(),
});
export const SkipTurnSchema = z.object({ actionId });
export const AcceptGuessSchema = z.object({
  actionId,
  playerId: z.string().min(1).max(64),
});

export const clientEventSchemas = {
  create_room: CreateRoomSchema,
  join_room: JoinRoomSchema,
  resume_session: ResumeSessionSchema,
  update_room_settings: UpdateRoomSettingsSchema,
  update_barricade_settings: UpdateBarricadeSettingsSchema,
  barricade_move: BarricadeMoveSchema,
  barricade_place_wall: BarricadePlaceWallSchema,
  update_battleship_settings: UpdateBattleshipSettingsSchema,
  battleship_place_ships: BattleshipPlaceShipsSchema,
  battleship_fire: BattleshipFireSchema,
  update_storychain_settings: UpdateStorychainSettingsSchema,
  storychain_submit_sentence: StorychainSubmitSentenceSchema,
  storychain_react: StorychainReactSchema,
  battleship_special: BattleshipSpecialSchema,
  storychain_accuse: StorychainAccuseSchema,
  storychain_done_hunting: StorychainDoneHuntingSchema,
  update_dibs_settings: UpdateDibsSettingsSchema,
  dibs_call: DibsCallSchema,
  dibs_grab: DibsGrabSchema,
  next_round: NextRoundSchema,
  update_rankpanic_settings: UpdateRankPanicSettingsSchema,
  rankpanic_order: RankPanicOrderSchema,
  update_forgery_settings: UpdateForgerySettingsSchema,
  forgery_stroke: ForgeryStrokeEventSchema,
  forgery_undo: ForgeryUndoSchema,
  forgery_clear: ForgeryClearSchema,
  forgery_done: ForgeryDoneSchema,
  forgery_peek: ForgeryPeekSchema,
  forgery_vote: ForgeryVoteSchema,
  update_shove_settings: UpdateShoveSettingsSchema,
  shove_aim: ShoveAimEventSchema,
  shove_banana: ShoveBananaSchema,
  update_fine_settings: UpdateFineSettingsSchema,
  fine_use: FineUseSchema,
  fine_brace: FineBraceSchema,
  fine_sabotage: FineSabotageSchema,
  fine_accuse: FineAccuseSchema,
  update_pivot_settings: UpdatePivotSettingsSchema,
  update_hangon_settings: UpdateHangOnSettingsSchema,
  steer: SteerSchema,
  send_emote: SendEmoteSchema,
  set_look: SetLookSchema,
  change_game: ChangeGameSchema,
  add_bot: AddBotSchema,
  start_game: StartGameSchema,
  submit_question: SubmitQuestionSchema,
  submit_answer: SubmitAnswerSchema,
  submit_guess: SubmitGuessSchema,
  next_turn: NextTurnSchema,
  restart_round: RestartRoundSchema,
  return_to_lobby: ReturnToLobbySchema,
  leave_room: LeaveRoomSchema,
  kick_player: KickPlayerSchema,
  end_round: EndRoundSchema,
  skip_answer: SkipAnswerSchema,
  skip_turn: SkipTurnSchema,
  accept_guess: AcceptGuessSchema,
} as const;
export type ClientEventName = keyof typeof clientEventSchemas;
export type ClientEventPayload<K extends ClientEventName> = z.infer<(typeof clientEventSchemas)[K]>;

// ---------- Snapshot (server -> client, already filtered per viewer) ----------

export const HistoryEntrySchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('question'),
    turn: z.number().int(),
    askerId: z.string(),
    text: z.string(),
    answers: z.array(z.object({ playerId: z.string(), answer: AnswerSchema, auto: z.boolean() })),
  }),
  z.object({
    kind: z.literal('guess'),
    turn: z.number().int(),
    playerId: z.string(),
    text: z.string(),
    correct: z.boolean(),
  }),
  z.object({
    kind: z.literal('skip'),
    turn: z.number().int(),
    playerId: z.string(),
    reason: SkipReasonSchema,
  }),
  z.object({
    kind: z.literal('question_cancelled'),
    turn: z.number().int(),
    askerId: z.string(),
    text: z.string(),
  }),
]);
export type HistoryEntry = z.infer<typeof HistoryEntrySchema>;

export const PlayerSnapshotSchema = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string(),
  connected: z.boolean(),
  isHost: z.boolean(),
  afk: z.boolean(),
  solved: z.boolean(),
  /** Null for the viewer's own card until solved / round over. */
  identity: z.string().nullable(),
  questionsAsked: z.number().int(),
  wrongGuesses: z.number().int(),
  roundScore: z.number().int(),
  totalScore: z.number().int(),
});
export type PlayerSnapshot = z.infer<typeof PlayerSnapshotSchema>;

export const RoundResultsSchema = z.object({
  reason: RoundEndReasonSchema,
  players: z.array(
    z.object({
      id: z.string(),
      identity: z.string(),
      solved: z.boolean(),
      questionsAsked: z.number().int(),
      guessesMade: z.number().int(),
      wrongGuesses: z.number().int(),
      roundScore: z.number().int(),
      totalScore: z.number().int(),
    }),
  ),
});
export type RoundResults = z.infer<typeof RoundResultsSchema>;

export const RoomSnapshotSchema = z.object({
  code: z.string(),
  gameType: GameTypeSchema,
  phase: AnyPhaseSchema,
  pausedFrom: AnyPhaseSchema.nullable(),
  hostId: z.string(),
  youId: z.string(),
  /** Server clock at send time, so clients can correct countdowns for clock skew. */
  serverTime: z.number(),
  players: z.array(PlayerSnapshotSchema),
  settings: SettingsSchema,
  list: z.object({ name: z.string(), count: z.number().int() }).nullable(),
  roundNumber: z.number().int(),
  round: z
    .object({
      order: z.array(z.string()),
      activeId: z.string().nullable(),
      cyclesCompleted: z.number().int(),
      maxCycles: z.number().int(),
    })
    .nullable(),
  pending: z
    .object({
      askerId: z.string(),
      text: z.string(),
      required: z.array(z.string()),
      answeredBy: z.array(z.string()),
      timedOut: z.boolean(),
      yourAnswer: AnswerSchema.nullable(),
    })
    .nullable(),
  reveal: z
    .object({
      askerId: z.string(),
      text: z.string(),
      answers: z.array(z.object({ playerId: z.string(), answer: AnswerSchema, auto: z.boolean() })),
    })
    .nullable(),
  history: z.array(HistoryEntrySchema),
  timer: z
    .object({ kind: TimerKindSchema, deadline: z.number().nullable(), paused: z.boolean() })
    .nullable(),
  results: RoundResultsSchema.nullable(),
  barricade: BarricadeSnapshotSchema.nullable().optional(),
  battleship: BattleshipSnapshotSchema.nullable().optional(),
  storychain: StorychainSnapshotSchema.nullable().optional(),
  dibs: DibsSnapshotSchema.nullable().optional(),
  rankpanic: RankPanicSnapshotSchema.nullable().optional(),
  forgery: ForgerySnapshotSchema.nullable().optional(),
  shove: ShoveSnapshotSchema.nullable().optional(),
  fine: FineSnapshotSchema.nullable().optional(),
  pivot: PivotSnapshotSchema.nullable().optional(),
  hangon: HangOnSnapshotSchema.nullable().optional(),
  /** Shapes and hats by player id. Colours are on the players themselves. */
  looks: z.record(z.string(), LookSchema.omit({ color: true })).optional(),
  /** Seats played by the server. */
  bots: z.array(z.string()).optional(),
  /** Games won in this room tonight, across every game. */
  wins: z.record(z.string(), z.number().int()).optional(),
});
export type RoomSnapshot = z.infer<typeof RoomSnapshotSchema>;

export const serverEventNames = [
  'room_created',
  'room_joined',
  'room_updated',
  'game_started',
  'turn_changed',
  'question_submitted',
  'answer_progress',
  'answers_revealed',
  'guess_result',
  'player_solved',
  'round_ended',
  'game_error',
  'player_disconnected',
  'player_reconnected',
  'barricade_moved',
  'barricade_wall_placed',
  'barricade_pickup',
  'barricade_wall_smashed',
  'barricade_turn_changed',
  'barricade_game_over',
  'battleship_shot_result',
  'battleship_volley',
  'battleship_ship_sunk',
  'battleship_player_eliminated',
  'battleship_turn_changed',
  'battleship_game_over',
  'storychain_sentence_submitted',
  'storychain_turn_changed',
  'storychain_game_over',
  'storychain_reaction_updated',
  'dibs_called',
  'dibs_locked',
  'dibs_revealed',
  'dibs_game_over',
  'player_locked',
  'round_revealed',
  'game_finished',
  'live',
  'pivot_delivered',
  'pivot_late',
  'hangon_rescue',
  'fine_done',
  'fine_missed',
  'fine_fumble',
  'fine_hazard',
  'emote',
  'game_changed',
] as const;
export type ServerEventName = (typeof serverEventNames)[number];

export const GameErrorSchema = z.object({ code: z.string(), message: z.string(), actionId: z.string().optional() });
export type GameErrorPayload = z.infer<typeof GameErrorSchema>;

export const DEFAULT_SETTINGS: Settings = {
  mode: 'text',
  maxTurnsPerPlayer: 10,
  answerTimeoutSec: null,
  turnTimeoutSec: null,
  timeoutAction: 'HOST_DECIDES',
};

// ---------- Server -> client payloads ----------

export const SessionPayloadSchema = z.object({
  playerId: z.string(),
  reconnectToken: z.string(),
  snapshot: RoomSnapshotSchema,
});
export type SessionPayload = z.infer<typeof SessionPayloadSchema>;
