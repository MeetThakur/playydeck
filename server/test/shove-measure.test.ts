import { it, expect } from 'vitest';
import { createShoveRoom, reduceShove } from '../src/shove/engine.js';
import { shoveBot } from '../src/shove/bot.js';
import { drive, seeded } from './tableHarness.js';

it.runIf(process.env.SHOVE_MEASURE === '1')('measures seeded bot games and a stationary control', () => {
  for (const count of [2, 4, 8]) {
    const bouts = 100;
    const seatWins = Array<number>(count).fill(0);
    const histogram = Array<number>(10).fill(0);
    const samples: number[] = [];
    const totals = { turns: 0, knock: 0, own: 0, crumble: 0, idle: 0, calls: 0, botMs: 0, maxMs: 0, controlWins: 0 };
    for (let i = 0; i < 25; i++) {
      for (const control of [false, true]) {
        const rng = seeded(5115 + i);
        const t = drive(createShoveRoom({
          code: 'MEAS', hostId: 'bot-0', hostName: 'Bot 0', hostToken: 'test', now: 0, graceMs: 2000,
        }), reduceShove, rng);
        t.join(...Array.from({ length: count - 1 }, (_, i) => `bot-${i + 1}`));
        t.do({ type: 'update_shove_settings', settings: { bouts: 5 }, playerId: 'bot-0' });
        t.start();
        let rounds = 0;
        while (t.s.phase !== 'GAME_OVER' && rounds++ < 150) {
          if (t.s.phase === 'AIM') {
            const order = [...t.s.players].sort((a, b) => Number(a.alive) - Number(b.alive));
            if (control && order.some((p) => p.id === 'bot-0' && p.alive)) {
              t.do({ type: 'shove_aim', playerId: 'bot-0', aim: { angle: 0, power: 0 }, locked: true });
            }
            for (const p of order) {
              const started = performance.now();
              const move = shoveBot(t.s, p.id, rng, `m-${rounds}-${p.id}`);
              const duration = performance.now() - started;
              if (!control && move) {
                samples.push(duration);
                totals.calls++;
                totals.botMs += duration;
                totals.maxMs = Math.max(totals.maxMs, duration);
              }
              if (move) t.do(move.action);
            }
            if (t.s.phase === 'AIM') t.timeUp();
          }
          const { phase, replay, turn, round } = t.s;
          if (!control && phase === 'LAUNCH' && replay && round <= 4) {
            totals.turns++;
            if (replay.aims.every((a) => a.power === 0)) totals.idle++;
            for (const m of replay.moments) if (m.kind === 'fall') {
              if (m.crumbled) totals.crumble++;
              else if (m.by) totals.knock++;
              else totals.own++;
            }
          }
          t.timeUp();
          if (t.s.phase === 'BOUT_END' && t.s.round <= 4) {
            if (control) {
              if (t.s.boutWinnerIds.includes('bot-0')) totals.controlWins += 1 / t.s.boutWinnerIds.length;
            } else {
              histogram[turn]!++;
              for (const id of t.s.boutWinnerIds) seatWins[Number(id.split('-').at(-1))]! += 1 / t.s.boutWinnerIds.length;
            }
          }
        }
        expect(t.s.phase).toBe('GAME_OVER');
      }
    }
    const falls = totals.knock + totals.own + totals.crumble;
    samples.sort((a, b) => a - b);
    console.log(JSON.stringify({
      players: count, bouts, avgTurns: totals.turns / bouts, histogram,
      knock: totals.knock / falls, own: totals.own / falls, crumble: totals.crumble / falls,
      seatWins, idle: totals.idle / totals.turns, controlWinShare: totals.controlWins / bouts,
      meanBotMs: totals.botMs / totals.calls, p99BotMs: samples[Math.floor(samples.length * 0.99)], maxBotMs: totals.maxMs,
    }));
  }
}, 55000);
