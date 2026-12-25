import { BATTLESHIP_FLEET_DEF, BattleshipSnapshotSchema, ErrorCode, PLAYER_COLORS, type BattleshipShipPlacement } from '@whoami/shared';
import { describe, expect, it } from 'vitest';
import {
  createBattleshipRoom,
  isValidFleetPlacement,
  nextBattleshipDeadline,
  reduceBattleship,
  snapshotForBattleship,
  type BattleshipAction,
  type BattleshipCtx,
  type BattleshipGameEvent,
  type BattleshipGameState,
} from '../src/battleship/index.js';

const GRACE = 30_000;
/** Every ship lies flat against the left edge: carrier on row 0, then rows 2, 4, 6 and 8. */
const FLEET: BattleshipShipPlacement[] = BATTLESHIP_FLEET_DEF.map((d, i) => ({ ...d, x: 0, y: i * 2, orientation: 'h' }));

/** Drives one room, keeping the latest state and the events of the last step. */
class Table {
  s: BattleshipGameState;
  events: BattleshipGameEvent[] = [];
  ctx: BattleshipCtx = { now: 1000, rng: () => 0 };
  private n = 0;

  constructor(players: number) {
    this.s = createBattleshipRoom({ code: 'BATS', hostId: 'p1', hostName: 'p1', hostToken: 't', now: 1000, graceMs: GRACE });
    for (let i = 2; i <= players; i++) this.do({ type: 'join', playerId: `p${i}`, name: `p${i}`, token: 't' });
  }
  try(a: object) {
    return reduceBattleship(this.s, { actionId: `a${++this.n}`, ...a } as BattleshipAction, this.ctx);
  }
  do(a: object): this {
    const r = this.try(a);
    if (!r.ok) throw new Error(`${JSON.stringify(a)} refused: ${r.error.message}`);
    this.s = r.state;
    this.events = r.events;
    return this;
  }
  refused(a: object): string | null {
    const r = this.try(a);
    return r.ok ? null : r.error.code;
  }
  start(settings = {}): this {
    this.do({ type: 'update_battleship_settings', playerId: 'p1', settings });
    return this.do({ type: 'start_game', playerId: 'p1' });
  }
  place(...ids: string[]): this {
    for (const playerId of ids) this.do({ type: 'battleship_place_ships', playerId, ships: FLEET });
    return this;
  }
  battle(settings = {}): this {
    return this.start(settings).place(...this.s.players.map((p) => p.id));
  }
  fire(playerId: string, targetId: string, x: number, y: number): this {
    return this.do({ type: 'battleship_fire', playerId, targetId, x, y });
  }
  special(playerId: string, targetId: string, kind: string, x: number, y: number, axis?: 'h' | 'v'): this {
    return this.do({ type: 'battleship_special', playerId, targetId, kind, x, y, axis });
  }
  /** Skips ahead by letting whoever is up run out of time. */
  turnTo(id: string): this {
    for (let i = 0; this.s.activeId !== id && i < 5; i++) this.do({ type: 'expire', seq: this.s.timer!.seq });
    expect(this.s.activeId).toBe(id);
    return this;
  }
  /** `by` sinks these ships of `target`, everyone else sitting it out. */
  sink(by: string, target: string, ...shipIds: string[]): this {
    for (const ship of FLEET.filter((f) => shipIds.includes(f.id))) {
      for (let k = 0; k < ship.size; k++) this.turnTo(by).fire(by, target, k, ship.y);
    }
    return this;
  }
  later(ms: number, a: object): this {
    this.ctx = { ...this.ctx, now: this.ctx.now + ms };
    return this.do(a);
  }
  p = (id: string) => this.s.players.find((x) => x.id === id)!;
  view = (id: string) => BattleshipSnapshotSchema.parse(snapshotForBattleship(this.s, id, 0).battleship);
  types = () => this.events.map((e) => e.type);
}

const ALL = FLEET.map((f) => f.id);

describe('Battleship special weapons', () => {
  it('scout: shows the attacker a clipped 3x3, does no damage and spends the turn', () => {
    const t = new Table(3).battle().special('p1', 'p2', 'scout', 0, 1);
    const seen = t.view('p1').spotted;
    expect(seen).toHaveLength(6);
    for (const c of seen) expect(c).toEqual({ targetId: 'p2', x: c.x, y: c.y, ship: c.y !== 1 });
    expect(t.p('p2').shotsReceived).toEqual([]);
    expect(t.s.activeId).toBe('p2');
    expect(t.s.lastShot).toBeNull();
    expect(t.types()).toEqual(['battleship_volley', 'battleship_turn_changed']);
  });

  it('scout: tells nobody else what it found', () => {
    const t = new Table(3).battle().special('p1', 'p2', 'scout', 0, 1);
    for (const id of ['p2', 'p3', 'stranger']) expect(t.view(id).spotted).toEqual([]);
    const volley = t.view('p3').lastVolley!;
    expect(volley.cells).toHaveLength(6);
    expect(volley.cells.every((c) => c.result === 'scouted' && Object.keys(c).length === 3)).toBe(true);
    expect(t.events[0]).toEqual({ type: 'battleship_volley', volley });
  });

  it('barrage: hits a plus, skipping cells off the board or already shot', () => {
    const t = new Table(2).battle().fire('p1', 'p2', 1, 0).turnTo('p1').special('p1', 'p2', 'barrage', 0, 0);
    expect(t.s.lastVolley).toMatchObject({
      weapon: 'barrage', axis: null, sunk: [],
      cells: [{ x: 0, y: 0, result: 'hit' }, { x: 0, y: 1, result: 'miss' }],
    });
    expect(t.types()).toEqual(['battleship_volley', 'battleship_shot_result', 'battleship_shot_result', 'battleship_turn_changed']);
    expect(t.p('p2').shotsReceived).toHaveLength(3);
  });

  it('barrage: is refused, and kept, when there is nothing left to hit', () => {
    const t = new Table(2).battle();
    for (const [x, y] of [[9, 9], [8, 9], [9, 8]]) t.turnTo('p1').fire('p1', 'p2', x!, y!);
    t.turnTo('p1');
    const barrage = { type: 'battleship_special', playerId: 'p1', targetId: 'p2', kind: 'barrage', x: 9, y: 9 };
    expect(t.refused(barrage)).toBe(ErrorCode.ALREADY_TARGETED);
    expect(t.p('p1').specials.barrage).toBe('ready');
  });

  it('torpedo: turns water into misses, stops at the first unhit ship and swims through old shots', () => {
    const t = new Table(2).battle().fire('p1', 'p2', 3, 0).turnTo('p1').fire('p1', 'p2', 3, 1).turnTo('p1');
    t.special('p1', 'p2', 'torpedo', 3, 7, 'v');
    // (3,0) is an old hit and (3,1) an old miss; the battleship is waiting on row 2.
    expect(t.s.lastVolley).toMatchObject({ weapon: 'torpedo', axis: 'v', cells: [{ x: 3, y: 2, result: 'hit' }] });
    t.turnTo('p2').special('p2', 'p1', 'torpedo', 4, 3, 'h');
    expect(t.s.lastVolley!.cells).toEqual(Array.from({ length: 10 }, (_, x) => ({ x, y: 3, result: 'miss' })));
  });

  it('torpedo: needs a direction, and something new to reveal', () => {
    const t = new Table(2).battle();
    const torpedo = { type: 'battleship_special', playerId: 'p1', targetId: 'p2', kind: 'torpedo', x: 0, y: 1 };
    expect(t.refused(torpedo)).toBe(ErrorCode.INVALID_INPUT);
    for (let x = 0; x < 10; x++) t.turnTo('p1').fire('p1', 'p2', x, 1);
    expect(t.turnTo('p1').refused({ ...torpedo, axis: 'h' })).toBe(ErrorCode.ALREADY_TARGETED);
  });

  it('works once, and never when switched off', () => {
    const t = new Table(2).battle().special('p1', 'p2', 'scout', 5, 5).turnTo('p1');
    const scout = { type: 'battleship_special', playerId: 'p1', targetId: 'p2', kind: 'scout', x: 1, y: 1 };
    expect(t.refused(scout)).toBe(ErrorCode.SPECIAL_UNAVAILABLE);
    expect(t.view('p1').yourSpecials).toEqual([
      { kind: 'scout', state: 'used' }, { kind: 'barrage', state: 'ready' }, { kind: 'torpedo', state: 'ready' },
    ]);
    const off = new Table(2).battle({ specials: false });
    expect(off.refused(scout)).toBe(ErrorCode.SPECIAL_UNAVAILABLE);
    expect(off.view('p1').yourSpecials).toEqual([]);
    expect(new Table(2).view('p1').yourSpecials).toEqual([]);
  });

  it('goes down with the ship that carries it, unless already used', () => {
    const t = new Table(2).battle().turnTo('p2').special('p2', 'p1', 'scout', 5, 5).sink('p1', 'p2', 'carrier', 'submarine').turnTo('p2');
    expect(t.p('p2').specials).toEqual({ scout: 'used', barrage: 'ready', torpedo: 'lost' });
    expect(t.refused({ type: 'battleship_special', playerId: 'p2', targetId: 'p1', kind: 'torpedo', x: 0, y: 1, axis: 'h' })).toBe(ErrorCode.SPECIAL_UNAVAILABLE);
  });

  it('obeys the usual turn, target and phase rules', () => {
    const t = new Table(3).start();
    const scout = { type: 'battleship_special', playerId: 'p1', targetId: 'p2', kind: 'scout', x: 1, y: 1 };
    expect(t.refused(scout)).toBe(ErrorCode.WRONG_PHASE);
    t.place('p1', 'p2', 'p3');
    expect(t.refused({ ...scout, playerId: 'p2', targetId: 'p1' })).toBe(ErrorCode.NOT_YOUR_TURN);
    expect(t.refused({ ...scout, targetId: 'p1' })).toBe(ErrorCode.CANNOT_TARGET_SELF);
    expect(t.refused({ ...scout, targetId: 'nobody' })).toBe(ErrorCode.INVALID_INPUT);
    t.sink('p1', 'p2', ...ALL).turnTo('p1');
    expect(t.refused(scout)).toBe(ErrorCode.TARGET_ELIMINATED);
  });

  it('extra shot: any hit keeps the turn, but not a scout, a miss or an elimination', () => {
    const t = new Table(3).battle({ extraShotOnHit: true });
    expect(t.special('p1', 'p2', 'barrage', 0, 1).s.activeId).toBe('p1');
    expect(t.special('p1', 'p2', 'torpedo', 9, 0, 'v').s.activeId).toBe('p2');
    expect(t.turnTo('p1').special('p1', 'p2', 'scout', 1, 1).s.activeId).toBe('p2');
    for (const ship of FLEET) {
      for (let x = 0; x < ship.size; x++) {
        if (!t.p('p2').shotsReceived.some((c) => c.x === x && c.y === ship.y)) t.turnTo('p1').fire('p1', 'p2', x, ship.y);
      }
    }
    expect(t.p('p2').alive).toBe(false);
    expect(t.s.activeId).toBe('p3');
  });
});

describe('Battleship volleys and what each player may see', () => {
  it('records plain shots, and the ships a volley sank', () => {
    const t = new Table(2).battle().fire('p1', 'p2', 0, 8).turnTo('p1').fire('p1', 'p2', 1, 8);
    expect(t.view('p2').lastVolley).toEqual({
      turn: 3, weapon: 'shot', attackerId: 'p1', targetId: 'p2', cells: [{ x: 1, y: 8, result: 'hit' }], axis: null, sunk: ['Destroyer'],
    });
    expect(t.types()).toEqual(['battleship_volley', 'battleship_shot_result', 'battleship_ship_sunk', 'battleship_turn_changed']);
    expect(t.view('p2').lastShot).toMatchObject({ x: 1, y: 8, result: 'hit', sunkShip: 'Destroyer' });
  });

  it('shows a rival only the ships already sunk, and everything once it is over', () => {
    const t = new Table(3).battle().fire('p1', 'p2', 0, 0).sink('p1', 'p2', 'destroyer');
    const ships = (viewer: string, of: string) => t.view(viewer).players.find((p) => p.id === of)!.ships!.map((x) => x.id);
    expect(ships('p1', 'p2')).toEqual(['destroyer']);
    expect(ships('p3', 'p2')).toEqual(['destroyer']);
    expect(ships('p1', 'p3')).toEqual([]);
    expect(ships('p2', 'p2')).toEqual(ALL);
    t.do({ type: 'leave', playerId: 'p2' }).sink('p1', 'p3', ...ALL);
    expect(t.s.phase).toBe('GAME_OVER');
    expect(t.s.winnerId).toBe('p1');
    expect(ships('p3', 'p1')).toEqual(ALL);
  });
});

describe('Battleship placement', () => {
  it('keeps the winning fleet after the winner leaves and clears it for the rematch', () => {
    const t = new Table(2).battle().sink('p1', 'p2', ...ALL);
    const result = t.view('p2');
    t.do({ type: 'leave', playerId: 'p1' });
    expect(t.s.players.map((p) => p.id)).toEqual(['p2']);
    expect(t.view('p2').players).toEqual([
      { ...result.players[0], connected: false, isHost: false },
      { ...result.players[1], isHost: true },
    ]);
    expect(t.view('p2').winnerId).toBe('p1');
    t.do({ type: 'return_to_lobby', playerId: 'p2' });
    t.do({ type: 'join', playerId: 'p3', name: 'p3', token: 't' });
    t.do({ type: 'start_game', playerId: 'p2' });
    expect(t.view('p2').players.map((p) => p.ships)).toEqual([[], []]);
  });

  it('gives everyone 90 seconds, then places the missing fleets', () => {
    const t = new Table(3).start().place('p1');
    expect(nextBattleshipDeadline(t.s)).toBe(1000 + 90_000);
    t.do({ type: 'expire', seq: t.s.timer!.seq });
    expect(t.s.phase).toBe('PLAYING');
    expect(t.p('p1').ships).toEqual(FLEET);
    for (const p of t.s.players) expect(isValidFleetPlacement(p.ships).valid).toBe(true);
  });

  it('scales that clock with the server, and has none when turns are untimed', () => {
    const quick = new Table(2);
    quick.ctx.timerScale = 0.1;
    expect(quick.start().s.timer!.deadline).toBe(1000 + 9_000);
    expect(new Table(2).start({ turnTimeoutSec: null }).s.timer).toBeNull();
  });

  it('lets a ready player change their mind until the battle begins', () => {
    const t = new Table(2).start().place('p1');
    const moved = FLEET.map((f) => ({ ...f, y: f.y + 1 }));
    t.do({ type: 'battleship_place_ships', playerId: 'p1', ships: moved });
    expect(t.s.phase).toBe('PLACEMENT');
    expect(t.p('p1').ships).toEqual(moved);
  });

  it('refuses ships that are not in the standard fleet', () => {
    const swap = (patch: object) => [{ ...FLEET[0]!, ...patch }, ...FLEET.slice(1)];
    expect(isValidFleetPlacement(FLEET).valid).toBe(true);
    for (const bad of [swap({ name: 'Battleship' }), swap({ name: '<b>hi</b>' }), swap({ size: 2 }), swap({ id: 'cruiser' })]) {
      expect(isValidFleetPlacement(bad).valid).toBe(false);
    }
  });
});

describe('Battleship regressions', () => {
  it('hands out named colours, reusing the first one free', () => {
    const t = new Table(3);
    expect(t.s.players.map((p) => p.color)).toEqual(PLAYER_COLORS.slice(0, 3));
    t.do({ type: 'leave', playerId: 'p2' }).do({ type: 'join', playerId: 'p4', name: 'p4', token: 't' });
    expect(t.p('p4').color).toBe(PLAYER_COLORS[1]);
  });

  it('only lets the host start a rematch, and only once the game is over', () => {
    const t = new Table(2).battle();
    expect(t.refused({ type: 'restart_game', playerId: 'p1' })).toBe(ErrorCode.WRONG_PHASE);
    t.sink('p1', 'p2', ...ALL);
    expect(t.refused({ type: 'restart_game', playerId: 'p2' })).toBe(ErrorCode.NOT_HOST);
    expect(t.do({ type: 'restart_game', playerId: 'p1' }).s.phase).toBe('PLACEMENT');
    expect(t.p('p2')).toMatchObject({ alive: true, shotsReceived: [], sunkShips: [], spotted: [] });
  });

  it('picks the first to fire at random, but not the last winner', () => {
    const starter = (rng: number) => {
      const t = new Table(4).start();
      t.ctx.rng = () => rng;
      return t.place('p1', 'p2', 'p3', 'p4').s.activeId;
    };
    expect([0, 0.3, 0.6, 0.99].map(starter)).toEqual(['p1', 'p2', 'p3', 'p4']);
    const t = new Table(2).battle().sink('p1', 'p2', ...ALL).do({ type: 'restart_game', playerId: 'p1' });
    expect(t.place('p1', 'p2').s.activeId).toBe('p2');
  });

  it('resumes under a new host when the old one never comes back', () => {
    const t = new Table(3).battle().later(5000, { type: 'disconnect', playerId: 'p1' });
    expect(t.s.phase).toBe('PAUSED');
    expect(t.s.timer!.deadline).toBeNull();
    t.later(GRACE, { type: 'sweep' });
    expect(t.s).toMatchObject({ phase: 'PLAYING', pausedFrom: null, hostId: 'p2', activeId: 'p2' });
    expect(t.s.timer!.deadline).toBe(t.ctx.now + 30_000);
    expect(t.types()).toContain('resumed');
  });

  it('stays paused until the new host is actually there', () => {
    const t = new Table(3).battle().do({ type: 'disconnect', playerId: 'p1' });
    t.later(10, { type: 'disconnect', playerId: 'p2' }).later(10, { type: 'disconnect', playerId: 'p3' });
    t.later(GRACE - 20, { type: 'sweep' });
    expect(t.s).toMatchObject({ phase: 'PAUSED', hostId: 'p2' });
    expect(t.do({ type: 'reconnect', playerId: 'p2' }).s).toMatchObject({ phase: 'PLAYING', activeId: 'p2' });
    expect(t.s.timer!.deadline).not.toBeNull();
  });

  it('gives the returning host their turn and their remaining time back', () => {
    const t = new Table(2).battle().later(10_000, { type: 'disconnect', playerId: 'p1' }).later(5000, { type: 'reconnect', playerId: 'p1' });
    expect(t.s).toMatchObject({ phase: 'PLAYING', activeId: 'p1' });
    expect(t.s.timer!.deadline).toBe(t.ctx.now + 20_000);
  });

  it('makes the last player the winner when the rest are gone, even while paused', () => {
    const swept = new Table(2).battle().do({ type: 'disconnect', playerId: 'p1' }).later(GRACE, { type: 'sweep' });
    expect(swept.s).toMatchObject({ phase: 'GAME_OVER', winnerId: 'p2', pausedFrom: null });
    const left = new Table(2).battle().do({ type: 'disconnect', playerId: 'p1' }).do({ type: 'leave', playerId: 'p2' });
    expect(left.s).toMatchObject({ phase: 'GAME_OVER', winnerId: 'p1' });
  });

  it('passes the turn to the next living seat when the active player goes', () => {
    const at3 = () => new Table(4).battle().turnTo('p3');
    expect(at3().do({ type: 'leave', playerId: 'p3' }).s.activeId).toBe('p4');
    expect(at3().do({ type: 'disconnect', playerId: 'p3' }).s.activeId).toBe('p4');
    expect(at3().turnTo('p4').do({ type: 'leave', playerId: 'p4' }).s.activeId).toBe('p1');
    const sunk = new Table(4).battle().sink('p1', 'p4', ...ALL).turnTo('p3').do({ type: 'leave', playerId: 'p3' });
    expect(sunk.s.activeId).toBe('p1');
    expect(new Table(4).battle().do({ type: 'leave', playerId: 'p3' }).s.activeId).toBe('p1');
  });

  it('does not let a departed fleet hold up the win', () => {
    const t = new Table(3).battle().sink('p1', 'p2', ...ALL).do({ type: 'leave', playerId: 'p3' });
    expect(t.s).toMatchObject({ phase: 'GAME_OVER', winnerId: 'p1' });
    const swept = new Table(3).battle().sink('p1', 'p2', ...ALL).do({ type: 'disconnect', playerId: 'p3' }).later(GRACE, { type: 'sweep' });
    expect(swept.s).toMatchObject({ phase: 'GAME_OVER', winnerId: 'p1' });
  });

  it('begins once the only player not ready drops, and gives them a fleet to return to', () => {
    const t = new Table(3).start().place('p1', 'p2').do({ type: 'disconnect', playerId: 'p3' });
    expect(t.s.phase).toBe('PLAYING');
    expect(isValidFleetPlacement(t.p('p3').ships).valid).toBe(true);
    t.do({ type: 'reconnect', playerId: 'p3' });
    expect(t.turnTo('p3').fire('p3', 'p1', 0, 0).p('p1').shotsReceived).toHaveLength(1);
  });

  it('begins once the only player not ready leaves or is swept', () => {
    expect(new Table(3).start().place('p1', 'p2').do({ type: 'leave', playerId: 'p3' }).s.phase).toBe('PLAYING');
    const host = new Table(3).start().place('p2', 'p3').do({ type: 'disconnect', playerId: 'p1' });
    expect(host.s.phase).toBe('PAUSED');
    expect(host.later(GRACE, { type: 'sweep' }).s).toMatchObject({ phase: 'PLAYING', hostId: 'p2' });
  });

  it('lets the host remove others mid-game, but not themselves', () => {
    const t = new Table(3).battle().turnTo('p2');
    expect(t.refused({ type: 'kick', playerId: 'p1', targetId: 'p1' })).toBe(ErrorCode.NOT_ALLOWED);
    expect(t.refused({ type: 'kick', playerId: 'p2', targetId: 'p3' })).toBe(ErrorCode.NOT_HOST);
    expect(t.do({ type: 'kick', playerId: 'p1', targetId: 'p2' }).s.activeId).toBe('p3');
    expect(t.do({ type: 'kick', playerId: 'p1', targetId: 'p3' }).s).toMatchObject({ phase: 'GAME_OVER', winnerId: 'p1' });
  });

  it('flags a player who lets the clock run out until they act again', () => {
    const t = new Table(2).battle().turnTo('p2');
    expect(t.p('p1').afk).toBe(true);
    expect(t.turnTo('p1').fire('p1', 'p2', 9, 9).p('p1').afk).toBe(false);
  });

  it('leaves the turn open if every living player is away, for the first one back', () => {
    const t = new Table(3).battle().sink('p2', 'p1', ...ALL).do({ type: 'disconnect', playerId: 'p2' }).do({ type: 'disconnect', playerId: 'p3' });
    expect(t.s).toMatchObject({ phase: 'PLAYING', activeId: null, timer: null });
    expect(t.do({ type: 'reconnect', playerId: 'p3' }).s.activeId).toBe('p3');
  });
});
