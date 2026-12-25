import { useState } from 'react';
import { ArrowRight, Check, Lock, LockOpen } from 'lucide-react';
import { RankPanicPhase, type RankPanicSnapshot, type RankPrompt, type RoomSnapshot } from '@whoami/shared';
import { burstFrom } from '../../lib/fx';
import { play } from '../../lib/sound';
import { useGame } from '../../lib/store';
import { nameOf, playerById } from '../../lib/view';
import { useCountdown } from '../../ui/controls';
import { Piece } from '../../ui/Piece';
import { Prompt, Stage, TurnCue } from '../../ui/Stage';
import { RankPanicFinale } from './Finale';
import { RankPanicLobby } from './Lobby';
import { DealReveal, GuessResults, resultMood, useRevealStep } from './Reveal';
import { SortStack } from './Stack';
import './RankPanic.css';

export function RankPanicScreen({ snapshot: s }: { snapshot: RoomSnapshot }) {
  const d = s.rankpanic;
  if (!d) return null;
  if (d.phase === RankPanicPhase.LOBBY) return <RankPanicLobby s={s} d={d} />;
  if (d.phase === RankPanicPhase.GAME_OVER) return <RankPanicFinale s={s} d={d} />;
  const promptId = d.promptId ?? d.round;
  return d.prompt && <Round key={`${s.code}-${promptId}`} s={s} d={d} prompt={d.prompt} promptId={promptId} />;
}

function Round({ s, d, prompt, promptId }: { s: RoomSnapshot; d: RankPanicSnapshot; prompt: RankPrompt; promptId: number }) {
  const { client } = useGame();
  const [order, setOrder] = useState(() => d.yourOrder ?? d.dealt);
  const [grabbed, setGrabbed] = useState(false);
  const step = useRevealStep(d);
  const revealing = d.phase === RankPanicPhase.REVEAL;
  const results = revealing && step >= prompt.options.length;
  const subject = playerById(s, d.subjectId);
  const isSubject = s.youId === d.subjectId;
  const isHost = s.youId === s.hostId;
  const locked = !!d.players.find((p) => p.id === s.youId)?.locked;
  const outstanding = d.players.filter((p) => !p.locked && playerById(s, p.id)?.connected);
  const subjectName = nameOf(s, d.subjectId);
  const waitText = outstanding.length === 1 ? `Waiting for ${nameOf(s, outstanding[0]!.id)}.` : `${outstanding.length} still ranking.`;
  const guesses = d.reveal?.guesses ?? [];

  const changeOrder = (next: number[]) => {
    setOrder(next);
    setGrabbed(true);
    play('tap');
    client.rankPanicOrder(promptId, next, false);
  };

  return (
    <div className="rank-table">
      <Stage
        s={s}
        info={{
          active: revealing ? [] : outstanding.map((p) => p.id),
          detail: (p) => {
            const row = d.players.find((x) => x.id === p.id);
            if (!row) return null;
            const pending = p.id === d.subjectId ? d.reveal?.subjectPoints : guesses.find((g) => p.id === g.playerId)?.points;
            const score = row.score - (revealing && !results ? pending ?? 0 : 0);
            return <span className="flex items-center justify-center gap-1 text-sm" aria-label={`${score} points${!revealing && row.locked ? ', locked' : ''}`}>
              {score}{!revealing && row.locked && <Lock size={12} strokeWidth={3} aria-hidden="true" />}
            </span>;
          },
          mood: (p) => {
            if (!revealing) return outstanding.some((x) => x.id === p.id) ? 'think' : 'smug';
            if (!results) return 'wow';
            const guess = guesses.find((g) => g.playerId === p.id);
            if (guess) return resultMood(guess.pairs);
            return p.id === d.subjectId && d.reveal?.subjectPoints ? 'happy' : 'idle';
          },
        }}
        tray={
          revealing ? (
            results ? (
              <div className="rank-actions">
                <Prompt title="Talk it out">{isHost ? 'Ready for the next ranking?' : 'The host moves it on.'}</Prompt>
                {isHost && <button type="button" className="btn-primary min-h-11" onClick={() => { play('lock'); client.nextRound(); }}>Next <ArrowRight size={17} /></button>}
              </div>
            ) : <Prompt title={step === 4 ? 'And in first place…' : 'From fifth to first'}>{isSubject ? 'Here’s what you ranked.' : `Here’s what ${subjectName} ranked.`}</Prompt>
          ) : (
            <div className="flex flex-col gap-1.5">
              <RankClock timer={d.timer} tick={!locked} />
              <div className="rank-actions">
                <Prompt title={locked ? 'Locked in' : grabbed ? 'Ready to lock?' : 'Drag to rank'}>{locked && waitText}</Prompt>
                <button type="button" className={`${locked ? 'btn-secondary' : 'btn-primary'} min-h-11 shrink-0`} onClick={(e) => {
                  play(locked ? 'tap' : 'lock');
                  if (!locked) burstFrom(e.currentTarget, 'dust', undefined, 0.55);
                  client.rankPanicOrder(promptId, order, !locked);
                }}>
                  {locked ? <LockOpen size={16} /> : <Lock size={16} />}{locked ? 'Unlock' : 'Lock it in'}
                </button>
              </div>
            </div>
          )
        }
      >
        {results && d.reveal ? <GuessResults s={s} d={d} reveal={d.reveal} prompt={prompt} /> : (
          <div className="rank-board">
            <header className="rank-head">
              {subject && <span className="rank-subject" aria-hidden="true"><Piece color={subject.color} size="100%" mood={revealing ? 'wow' : isSubject ? 'smug' : 'think'} look={{ x: isSubject ? 0.1 : 0.8, y: 0.65 }} className="relative" bot={s.bots?.includes(subject.id)} /></span>}
              <div className="min-w-0">
                <p className="rank-role">{revealing ? (isSubject ? 'Your ranking' : `${subjectName}’s ranking`) : isSubject ? "This one's about YOU. Be honest." : `What would ${subjectName} say?`}</p>
                <h1 className="rank-title">{prompt.title}</h1>
              </div>
            </header>
            {revealing && d.reveal
              ? <DealReveal s={s} prompt={prompt} reveal={d.reveal} step={step} />
              : <SortStack prompt={prompt} order={order} locked={locked} onOrder={changeOrder} />}
          </div>
        )}
        <TurnCue when={!revealing} text={isSubject ? 'Your taste!' : 'Read their mind!'} />
      </Stage>
    </div>
  );
}

function RankClock({ timer, tick }: { timer: RankPanicSnapshot['timer']; tick: boolean }) {
  const left = useCountdown(timer?.deadline, tick);
  if (left === null || !timer) return null;
  const hot = left < 6000;
  const seconds = Math.ceil(left / 1000);
  return (
    <div role="timer" aria-label={`${seconds} seconds left`} className="flex items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-tray-2">
        <div className={`h-full origin-left rounded-full transition-transform duration-200 ease-linear ${hot ? 'bg-no' : 'bg-accent'}`} style={{ transform: `scaleX(${Math.min(left / timer.totalMs, 1)})` }} />
      </div>
      <span className="numerals text-sm font-extrabold leading-none">{seconds}s</span>
    </div>
  );
}
