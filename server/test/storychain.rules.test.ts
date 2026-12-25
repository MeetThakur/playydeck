import { describe, expect, it } from 'vitest';
import {
  EMOTES, PLAYER_COLORS, STORYCHAIN_HUNT_SEC, StorychainPhase, StorychainSnapshotSchema, findWord, storyTokens,
  type StorychainSettingsPatch,
} from '@whoami/shared';
import { ENGINES } from '../src/engines.js';
import {
  createStorychainRoom, nextStorychainDeadline, reduceStorychain, snapshotForStorychain,
  type StorychainAction, type StorychainGameEvent, type StorychainGameState,
} from '../src/storychain/index.js';
import { SMUGGLE_WORDS } from '../src/storychain/words.js';

const GRACE = 60_000;
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
let n = 0;
const actionId = () => `a${++n}`;

function story(ids: string[], settings: StorychainSettingsPatch = {}, seed = 1) {
  const rng = seeded(seed);
  let s: StorychainGameState = createStorychainRoom('STORY', ids[0]!, ids[0]!, `t-${ids[0]}`, 0);
  const t = {
    now: 0,
    get s() { return s; },
    raw: (a: StorychainAction) => reduceStorychain(s, a, { now: t.now, rng }),
    do(a: StorychainAction): StorychainGameEvent[] {
      const before = structuredClone(s);
      const r = t.raw(a);
      expect(s).toEqual(before);
      if (r.error) throw new Error(r.error);
      s = r.state;
      return r.events;
    },
    view: (id: string) => StorychainSnapshotSchema.parse(snapshotForStorychain(s, id, t.now).storychain),
    active: () => s.order[s.turnIndex]!,
    act: (type: 'start_game' | 'restart_game' | 'return_to_lobby' | 'skip_turn' | 'leave' | 'storychain_done_hunting', playerId: string) =>
      t.do({ type, actionId: actionId(), playerId }),
    submit: (playerId: string, text: string) => t.do({ type: 'storychain_submit_sentence', actionId: actionId(), playerId, text }),
    /** The active writer hides their word as the third token. */
    write: () => t.submit(t.active(), `Then the ${s.word ?? 'cat'} arrived.`),
    writeAll() { while (s.phase === StorychainPhase.PLAYING) t.write(); },
    accuse: (playerId: string, line: number, tokenIndex: number | null) =>
      t.do({ type: 'storychain_accuse', actionId: actionId(), playerId, sentenceId: s.sentences[line]!.id, tokenIndex }),
    react: (playerId: string, emoji: string) =>
      t.do({ type: 'storychain_react', actionId: actionId(), playerId, sentenceId: s.sentences[0]!.id, emoji }),
    drop: (playerId: string) => t.do({ type: 'disconnect', playerId }),
    back: (playerId: string) => t.do({ type: 'reconnect', playerId }),
    expire: () => t.do({ type: 'expire', seq: s.timer!.seq }),
    sweepAfterGrace() { t.now += GRACE; return t.do({ type: 'sweep' }); },
  };
  for (const id of ids.slice(1)) t.do({ type: 'join', actionId: actionId(), playerId: id, name: id, token: `t-${id}` });
  t.do({ type: 'update_storychain_settings', actionId: actionId(), playerId: ids[0]!, settings: { roundsPerPlayer: 2, ...settings } });
  return t;
}
const playing = (ids: string[], settings?: StorychainSettingsPatch, seed?: number) => {
  const t = story(ids, settings, seed);
  t.act('start_game', ids[0]!);
  return t;
};
const types = (ev: StorychainGameEvent[]) => ev.map((e) => e.type);

describe('smuggled words', () => {
  it('has a clean word list', () => {
    expect(new Set(SMUGGLE_WORDS).size).toBe(SMUGGLE_WORDS.length);
    expect(SMUGGLE_WORDS.length).toBeGreaterThanOrEqual(200);
    for (const w of SMUGGLE_WORDS) {
      expect(w).toMatch(/^[a-z]{4,10}$/);
      expect(SMUGGLE_WORDS.filter((x) => x !== w && x.startsWith(w))).toEqual([]);
    }
  });

  it('shows the word to the active writer only, and only on their turn', () => {
    const t = playing(['a', 'b', 'c']);
    const word = t.s.word!;
    expect(SMUGGLE_WORDS).toContain(word);
    expect(t.view('a').yourWord).toBe(word);
    for (const id of ['b', 'c']) expect(JSON.stringify(snapshotForStorychain(t.s, id))).not.toContain(word);
    t.write();
    expect(t.view('a').yourWord).toBeNull();
    expect(t.view('b').yourWord).toBe(t.s.word);
  });

  it('refuses a line without the word, naming it, and accepts suffixes', () => {
    const t = playing(['a', 'b']);
    const word = t.s.word!;
    const r = t.raw({ type: 'storychain_submit_sentence', actionId: 'x', playerId: 'a', text: 'Nothing to see here.' });
    expect(r.error).toContain(word);
    expect(r.code).toBe('WORD_MISSING');
    expect(r.state).toBe(t.s);
    t.submit('a', `Two ${word.toUpperCase()}S, please!`);
    expect(t.s.sentences).toHaveLength(1);
  });

  it('never repeats a word, and a skipped turn takes its word along', () => {
    const t = playing(['a', 'b', 'c', 'd'], { roundsPerPlayer: 5 });
    const first = t.s.word!;
    t.act('skip_turn', 'a');
    expect(t.s.word).not.toBe(first);
    t.writeAll();
    expect(t.s.usedWords).toHaveLength(20);
    expect(new Set(t.s.usedWords).size).toBe(20);
    expect(t.s.sentences.map((l) => l.word)).not.toContain(first);
  });

  it('keeps the entire line out of room events in Pass the note', () => {
    const t = playing(['a', 'b'], { mode: 'pass_the_note' });
    const [submitted, turn] = t.write();
    expect(submitted).toEqual({ type: 'storychain_sentence_submitted' });
    expect(JSON.stringify(turn)).not.toContain(t.s.word!);
  });

  it('gives the same writing turn a fresh draft key on a timer-free rematch', () => {
    const t = playing(['a', 'b'], { turnTimeoutSec: null });
    const first = t.view('a');
    expect(first.gameId).toBeTruthy();
    while (t.s.phase === StorychainPhase.PLAYING) t.act('skip_turn', 'a');
    t.act('restart_game', 'a');
    const next = t.view('a');
    expect(next.turnNumber).toBe(first.turnNumber);
    expect(next.phase).toBe(first.phase);
    expect(next.gameId).not.toBe(first.gameId);
    expect(t.view('b').gameId).toBe(next.gameId);
  });

  it('goes straight to the reveal without scores when smuggling is off', () => {
    const t = playing(['a', 'b'], { smuggle: false });
    expect(t.view('a').yourWord).toBeNull();
    t.writeAll();
    expect(t.s.phase).toBe(StorychainPhase.REVEAL);
    expect(t.view('a')).toMatchObject({ scores: null, hunt: null });
  });

  it('skips the hunt when nobody wrote anything', () => {
    const t = playing(['a', 'b']);
    while (t.s.phase === StorychainPhase.PLAYING) t.act('skip_turn', 'a');
    expect(t.s.phase).toBe(StorychainPhase.REVEAL);
  });
});

describe('the hunt', () => {
  it('shows the whole story without giving anything away', () => {
    const t = playing(['a', 'b', 'c'], { turnTimeoutSec: null });
    t.writeAll();
    expect(t.s.phase).toBe(StorychainPhase.HUNT);
    expect(t.s.timer!.deadline).toBe(t.now + STORYCHAIN_HUNT_SEC * 1000);
    t.accuse('a', 1, 2);
    const v = t.view('b');
    expect(v.sentences).toHaveLength(6);
    for (const l of v.sentences) {
      expect(l).not.toHaveProperty('smuggled');
      expect(l).not.toHaveProperty('spottedBy');
      expect(l).not.toHaveProperty('word');
    }
    expect(v).toMatchObject({ yourWord: null, scores: null, hunt: { yourPicks: {}, doneIds: [] } });
    expect(t.view('a').hunt!.yourPicks).toEqual({ [t.s.sentences[1]!.id]: 2 });
  });

  it('checks, replaces and withdraws accusations', () => {
    const t = playing(['a', 'b']);
    expect(() => t.do({ type: 'storychain_accuse', actionId: 'early', playerId: 'a', sentenceId: 'x', tokenIndex: 0 })).toThrow();
    t.writeAll();
    expect(() => t.accuse('a', 0, 2)).toThrow('You wrote that line');
    for (const bad of [-1, 4, 1.5]) expect(() => t.accuse('a', 1, bad)).toThrow();
    expect(() => t.accuse('stranger', 1, 0)).toThrow();
    const id = t.s.sentences[1]!.id;
    t.accuse('a', 1, 0);
    t.accuse('a', 1, 2);
    expect(t.view('a').hunt!.yourPicks).toEqual({ [id]: 2 });
    t.accuse('a', 1, null);
    expect(t.view('a').hunt!.yourPicks).toEqual({});
  });

  it('ends when everyone connected is done; late changes keep you done', () => {
    const t = playing(['a', 'b', 'c']);
    t.writeAll();
    t.act('storychain_done_hunting', 'a');
    t.act('storychain_done_hunting', 'a');
    t.accuse('a', 1, 2);
    expect(t.view('b').hunt!.doneIds).toEqual(['a']);
    t.act('storychain_done_hunting', 'b');
    expect(types(t.drop('c'))).toEqual(['player_disconnected', 'storychain_game_over']);
    expect(t.s.phase).toBe(StorychainPhase.REVEAL);
  });

  it('scores spotting and fooling, best first, when time runs out', () => {
    const t = playing(['a', 'b', 'c']); // lines 0..5 by a, b, c, a, b, c
    t.writeAll();
    t.accuse('a', 1, 2); // right
    t.accuse('a', 2, 0); // wrong
    t.accuse('b', 0, 2); // right
    t.accuse('a', 4, 2); // right
    expect(types(t.expire())).toEqual(['storychain_game_over']);
    const v = t.view('c');
    // a: spotted 2, fooled c on line 0 and both on line 3. b: spotted 1, fooled c twice. c: fooled both twice.
    expect(v.scores).toEqual([
      { playerId: 'a', spotted: 2, fooled: 3, total: 5 },
      { playerId: 'c', spotted: 0, fooled: 4, total: 4 },
      { playerId: 'b', spotted: 1, fooled: 2, total: 3 },
    ]);
    expect(v.sentences[1]!.spottedBy).toEqual(['a']);
    expect(v.sentences[2]!.spottedBy).toEqual([]);
    expect(findWord(v.sentences[0]!.text, v.sentences[0]!.smuggled!)).toBe(2);
    expect(ENGINES.storychain.winners(t.s)).toEqual(['a']);
    expect(v.timer).toBeNull();
  });

  it('does not count someone who was away for the hunt as fooled', () => {
    const t = playing(['a', 'b', 'c']);
    t.writeAll();
    t.drop('c');
    t.expire();
    expect(t.view('a').scores!.map((x) => [x.playerId, x.total])).toEqual([['c', 4], ['a', 2], ['b', 2]]);
  });

  it('works for two, and still hunts when one of them walks out while writing', () => {
    const t = playing(['a', 'b']);
    t.write();
    t.write();
    t.act('leave', 'b');
    expect(t.s.phase).toBe(StorychainPhase.HUNT);
    t.accuse('a', 1, 2);
    t.act('storychain_done_hunting', 'a');
    expect(t.view('a').scores).toEqual([{ playerId: 'a', spotted: 1, fooled: 0, total: 1 }]);
  });

  it('does not make anyone hunt through nothing but their own lines', () => {
    const t = playing(['a', 'b']);
    t.write();
    t.act('leave', 'b');
    expect(t.s.phase).toBe(StorychainPhase.REVEAL);
  });

  it('keeps the settled result when someone leaves afterwards', () => {
    const t = playing(['a', 'b', 'c']);
    t.writeAll();
    t.expire();
    const before = t.view('a').scores!;
    t.act('leave', 'b');
    expect(t.view('a').scores).toEqual(before.filter((x) => x.playerId !== 'b'));
  });
});

describe('regressions', () => {
  it('sweep reports whom it removed', () => {
    const t = playing(['a', 'b', 'c']);
    t.drop('c');
    expect(nextStorychainDeadline(t.s)).toBe(GRACE);
    expect(t.sweepAfterGrace()).toContainEqual({ type: 'player_removed', playerId: 'c' });
  });

  it('resumes with a new host when the old one never returns', () => {
    const t = playing(['a', 'b', 'c']);
    t.write();
    const word = t.s.word;
    t.now = 10_000;
    expect(types(t.drop('a'))).toContain('paused');
    expect(t.view('b')).toMatchObject({ phase: 'PAUSED', timer: { deadline: null, paused: true } });
    const ev = types(t.sweepAfterGrace());
    expect(ev).toEqual(expect.arrayContaining(['player_removed', 'host_changed', 'resumed']));
    expect(t.s).toMatchObject({ phase: 'PLAYING', hostId: 'b', word });
    expect(t.active()).toBe('b');
    expect(t.s.timer!.deadline).toBe(t.now + 50_000);
  });

  it('gives a fresh turn with a full timer when the missing host was the writer', () => {
    const t = playing(['a', 'b', 'c']);
    t.drop('a');
    t.sweepAfterGrace();
    expect(t.s.phase).toBe(StorychainPhase.PLAYING);
    expect(t.active()).toBe('b');
    expect(t.s.timer!.deadline).toBe(t.now + 60_000);
  });

  it('pauses for a new host who is not there yet, and resumes when they are', () => {
    const t = playing(['a', 'b', 'c']);
    t.drop('b');
    t.drop('c');
    t.act('leave', 'a');
    expect(t.s).toMatchObject({ hostId: 'b', phase: 'PAUSED' });
    t.back('b');
    expect(t.s.phase).toBe(StorychainPhase.PLAYING);
  });

  it('keeps the turn where it was when an earlier writer leaves, and shortens the game', () => {
    const t = playing(['a', 'b', 'c', 'd']);
    t.write();
    t.write();
    const word = t.s.word;
    expect(t.active()).toBe('c');
    t.act('leave', 'b');
    expect(t.active()).toBe('c');
    expect(t.s.word).toBe(word);
    expect(t.s.totalTurns).toBe(7); // 2 written, c and d now, then a, c, d
    t.writeAll();
    expect(t.s.sentences.map((l) => l.authorId)).toEqual(['a', 'b', 'c', 'd', 'a', 'c', 'd']);
    expect(t.s.turnNumber).toBe(7);
  });

  it('ends the writing when the very last writer leaves', () => {
    const t = playing(['a', 'b', 'c']);
    for (let i = 0; i < 5; i++) t.write();
    t.act('leave', 'c');
    expect(t.s.phase).toBe(StorychainPhase.HUNT);
    expect(t.s).toMatchObject({ turnNumber: 5, totalTurns: 5, currentRound: 2 });
  });

  it('starts only from the lobby and restarts only once the story is out', () => {
    const t = playing(['a', 'b']);
    expect(() => t.act('start_game', 'a')).toThrow();
    expect(() => t.act('restart_game', 'a')).toThrow();
    t.writeAll();
    expect(() => t.act('start_game', 'a')).toThrow();
    expect(() => t.act('restart_game', 'b')).toThrow();
    t.accuse('a', 1, 2);
    t.act('restart_game', 'a');
    expect(t.s).toMatchObject({ phase: 'PLAYING', sentences: [], picks: {}, doneIds: [], turnNumber: 1 });
    expect(t.s.players.every((p) => p.sentencesWritten === 0)).toBe(true);
  });

  it('gives an active non-host writer 8s to return before skipping, and skips absent writers immediately when their turn comes round', () => {
    const t = playing(['a', 'b', 'c'], { turnTimeoutSec: null });
    t.write();
    const word = t.s.word;
    expect(types(t.drop('b'))).toEqual(['player_disconnected']);
    expect(t.active()).toBe('b');
    expect(nextStorychainDeadline(t.s)).toBe(t.now + 8_000);
    // Returning before 8s keeps the turn and word intact.
    t.now += 7_999;
    expect(t.do({ type: 'sweep' })).toEqual([]);
    expect(t.active()).toBe('b');
    expect(types(t.back('b'))).toEqual(['player_reconnected']);
    expect(t.s.word).toBe(word);
    expect(nextStorychainDeadline(t.s)).toBeNull();
    // Dropping again and missing the 8s window skips to c.
    expect(types(t.drop('b'))).toEqual(['player_disconnected']);
    const skipAt = t.now + 8_000;
    expect(nextStorychainDeadline(t.s)).toBe(skipAt);
    t.now = skipAt;
    expect(types(t.do({ type: 'sweep' }))).toEqual(['storychain_turn_changed']);
    expect(t.active()).toBe('c');
    // When b's next turn arrives while still disconnected, openTurn skips b immediately.
    t.write();
    t.write();
    expect(t.active()).toBe('c');
    t.back('b');
    t.write();
    expect(t.s.sentences.map((l) => l.authorId)).toEqual(['a', 'c', 'a', 'c']);
    expect(t.s.phase).toBe(StorychainPhase.HUNT);
  });

  it('scales the 8s disconnect grace by ctx.timerScale and lets an earlier turn timer win', () => {
    let s: StorychainGameState = createStorychainRoom('SCAL', 'a', 'a', 't-a', 0);
    s = reduceStorychain(s, { type: 'join', actionId: 'j1', playerId: 'b', name: 'b', token: 't-b' }, { now: 0 }).state;
    s = reduceStorychain(s, { type: 'update_storychain_settings', actionId: 'u1', playerId: 'a', settings: { turnTimeoutSec: 30 } }, { now: 0 }).state;
    s = reduceStorychain(s, { type: 'start_game', actionId: 'st1', playerId: 'a' }, { now: 0, timerScale: 0.5 }).state;
    s = reduceStorychain(s, { type: 'storychain_submit_sentence', actionId: 'sub1', playerId: 'a', text: `The ${s.word!} sat.` }, { now: 0, timerScale: 0.5 }).state;
    // b's scaled 30s turn ends at 15_000ms. Drop b at 1_000ms with timerScale 0.5 => skip at 5_000ms.
    const dropped = reduceStorychain(s, { type: 'disconnect', playerId: 'b' }, { now: 1_000, timerScale: 0.5 }).state;
    expect(nextStorychainDeadline(dropped)).toBe(5_000);
    expect(reduceStorychain(dropped, { type: 'sweep' }, { now: 4_999, timerScale: 0.5 }).state.order[dropped.turnIndex]).toBe('b');
    const skipped = reduceStorychain(dropped, { type: 'sweep' }, { now: 5_000, timerScale: 0.5 });
    expect(types(skipped.events)).toEqual(['storychain_turn_changed']);
    expect(skipped.state.order[skipped.state.turnIndex]).toBe('a');

    // Now drop b when only 3s remain on their turn timer (timer expires at 15_000ms, grace would be 20_000ms).
    const lateDrop = reduceStorychain(s, { type: 'disconnect', playerId: 'b' }, { now: 12_000, timerScale: 1 }).state;
    expect(nextStorychainDeadline(lateDrop)).toBe(15_000);
    const expired = reduceStorychain(lateDrop, { type: 'expire', seq: lateDrop.timer!.seq }, { now: 15_000, timerScale: 1 });
    expect(types(expired.events)).toEqual(['storychain_turn_changed']);
    expect(expired.state.players.find((p) => p.id === 'b')!.afk).toBe(true);
    expect(expired.state.order[expired.state.turnIndex]).toBe('a');
    expect(nextStorychainDeadline(expired.state)).toBe(15_000 + 30_000);
  });

  it('hands a freed colour to the next player', () => {
    const t = story(['a', 'b', 'c']);
    t.act('leave', 'b');
    t.do({ type: 'join', actionId: actionId(), playerId: 'd', name: 'd', token: 't-d' });
    expect(t.s.players.map((p) => p.color)).toEqual([PLAYER_COLORS[0], PLAYER_COLORS[2], PLAYER_COLORS[1]]);
  });

  it('takes reactions only from players, only known ones, and only once the story is out', () => {
    const t = playing(['a', 'b']);
    t.write();
    expect(() => t.react('b', 'laugh')).toThrow();
    t.writeAll();
    for (const e of EMOTES) t.react('b', e);
    expect(Object.keys(t.s.sentences[0]!.reactions)).toHaveLength(EMOTES.length);
    for (const bad of ['😂', 'constructor', '']) expect(() => t.react('b', bad)).toThrow();
    expect(() => t.react('stranger', 'laugh')).toThrow();
    t.expire();
    t.react('b', 'laugh');
    expect(t.s.sentences[0]!.reactions).not.toHaveProperty('laugh');
  });

  it('dedupes action ids per player', () => {
    const t = playing(['a', 'b']);
    t.do({ type: 'skip_turn', actionId: 'same', playerId: 'a' });
    expect(t.raw({ type: 'skip_turn', actionId: 'same', playerId: 'a' })).toMatchObject({ duplicate: true, events: [] });
    t.do({ type: 'skip_turn', actionId: 'same', playerId: 'b' });
    expect(t.s.turnNumber).toBe(3);
  });

  it('ignores a stale timer', () => {
    const t = playing(['a', 'b']);
    const seq = t.s.timer!.seq;
    t.write();
    expect(t.do({ type: 'expire', seq })).toEqual([]);
    t.expire();
    expect(t.s.players[1]!.afk).toBe(true);
    expect(t.active()).toBe('a');
  });
});

it('survives chaos: always finishes, always a valid view, never leaks a word', () => {
  for (let seed = 1; seed <= 150; seed++) {
    const rng = seeded(seed * 7919);
    const any = <T>(xs: readonly T[]): T => xs[Math.floor(rng() * xs.length)]!;
    const t = playing(['a', 'b', 'c', 'd', 'e'].slice(0, 2 + (seed % 4)), { turnTimeoutSec: seed % 2 ? null : 30 }, seed);
    let steps = 0;
    while (t.s.phase !== StorychainPhase.REVEAL && t.s.players.length) {
      if (++steps > 400) throw new Error(`seed ${seed} never ended in ${t.s.phase}`);
      const p = any(t.s.players);
      const roll = rng();
      if (roll < 0.12) p.connected ? t.drop(p.id) : t.back(p.id);
      else if (roll < 0.15) t.act('leave', p.id);
      else if (roll < 0.25) {
        t.now += 20_000;
        t.do({ type: 'sweep' });
      } else if (t.s.phase === StorychainPhase.PLAYING) t.write();
      else if (t.s.phase === StorychainPhase.HUNT) {
        const line = Math.floor(rng() * t.s.sentences.length);
        if (roll > 0.8) t.act('storychain_done_hunting', p.id);
        else if (t.s.sentences[line]!.authorId !== p.id) t.accuse(p.id, line, Math.floor(rng() * storyTokens(t.s.sentences[line]!.text).length));
      }
      const deadline = t.s.timer?.deadline;
      if (deadline != null && deadline <= t.now) t.expire();
      if (t.s.phase === StorychainPhase.PLAYING) {
        const activeConnected = t.s.players.find((x) => x.id === t.active())!.connected;
        expect(activeConnected || nextStorychainDeadline(t.s) !== null).toBe(true);
        expect(t.s.turnNumber).toBeLessThanOrEqual(t.s.totalTurns);
      }
      for (const viewer of t.s.players) {
        const v = t.view(viewer.id);
        if (t.s.word && v.yourWord === null) expect(JSON.stringify(v)).not.toContain(t.s.word);
      }
    }
  }
});
