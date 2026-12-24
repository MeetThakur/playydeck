import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { Hammer, RotateCw, Footprints, PanelTop } from 'lucide-react';
import {
  BARRICADE_TURN_TIMEOUT_OPTIONS, BarricadePhase,
  type BarricadeSnapshot, type Position, type RoomSnapshot, type Wall,
} from '@whoami/shared';
import { useGame } from '../../lib/store';
import { colorHex, nameOf } from '../../lib/view';
import { LobbyStage } from '../../ui/Lobby';
import { Finale } from '../../ui/Finale';
import { Segmented, Stepper, Switch } from '../../ui/controls';
import { Prompt, Stage, TurnCue } from '../../ui/Stage';
import { Board } from './Board';
import { cellName, crownDistances, legalSteps, posKey, previewWall, sameCell, wallAt, wallKey, type Step } from './rules';
import './barricade.css';

type Props = { s: RoomSnapshot; d: BarricadeSnapshot };
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const turnOptions = BARRICADE_TURN_TIMEOUT_OPTIONS.map((value) => ({ value, label: value === null ? 'Off' : `${value}s` }));

export function BarricadeScreen({ snapshot: s }: { snapshot: RoomSnapshot }) {
  const d = s.barricade;
  return d ? <Game key={s.code} s={s} d={d} /> : null;
}

function Game({ s, d }: Props) {
  const over = d.phase === BarricadePhase.GAME_OVER;
  const [settled, setSettled] = useState(over);
  useEffect(() => {
    if (!over) {
      setSettled(false);
      return;
    }
    const timer = window.setTimeout(() => setSettled(true), 620);
    return () => window.clearTimeout(timer);
  }, [over]);

  if (d.phase === BarricadePhase.LOBBY) return <Lobby s={s} d={d} />;
  if (over && settled) {
    const winner = d.players.find((p) => p.id === d.winnerId);
    const tookCrown = winner && sameCell(winner.position, d.goal);
    const title = !winner ? 'Race over' : winner.id === s.youId
      ? (tookCrown ? 'You took the crown!' : 'You won!')
      : (tookCrown ? `${winner.name} takes the crown!` : `${winner.name} wins!`);
    return (
      <Finale s={s} winnerIds={d.winnerId ? [d.winnerId] : []}
        title={title}
        rows={[...d.players].sort((a, b) => b.score - a.score || Number(b.id === d.winnerId) - Number(a.id === d.winnerId)).map((p) => ({
          id: p.id, score: plural(p.score, 'win'), note: `${plural(p.movesCount, 'move')} · ${plural(p.wallsPlaced, 'wall')} placed`,
        }))}
      />
    );
  }
  return <Table s={s} d={d} />;
}

function Lobby({ s, d }: Props) {
  const { client } = useGame();
  const { barricadesPerPlayer, turnTimeoutSec, powerTiles } = d.settings;
  return (
    <LobbyStage s={s}
      rules={[
        <>Race to the <b>crown</b> in the centre.</>,
        <>Take one step or lay a <b>two-tile wall</b>. Everyone needs a way through.</>,
        <>Leap over a neighbour. If the far side is blocked, jump around them.</>,
        <><b>Bricks</b> give two walls, <b>boots</b> give another turn and a <b>hammer</b> breaks a wall.</>,
      ]}
      settings={<>
        <Stepper label="Walls each" value={barricadesPerPlayer} min={5} max={10} onChange={(value) => client.updateBarricadeSettings({ barricadesPerPlayer: value })} />
        <Segmented label="Turn timer" value={turnTimeoutSec} options={turnOptions} onChange={(value) => client.updateBarricadeSettings({ turnTimeoutSec: value })} />
        <Switch label="Power tiles" checked={powerTiles} onChange={(value) => client.updateBarricadeSettings({ powerTiles: value })} />
      </>}
      summary={[[ 'Walls each', barricadesPerPlayer ], [ 'Turn timer', turnOptions.find((option) => option.value === turnTimeoutSec)?.label ], [ 'Power tiles', powerTiles ? 'On' : 'Off' ]]}
    />
  );
}

type WallAim = { track: Wall; wall: Wall; pinned?: boolean };
type Aims = { turn: number; wall?: WallAim; step?: Step };

function useTouch() {
  const [touch, setTouch] = useState(() => window.matchMedia('(pointer: coarse)').matches);
  useEffect(() => {
    const query = window.matchMedia('(pointer: coarse)');
    const update = () => setTouch(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return touch;
}

function Table({ s, d }: Props) {
  const { client, state } = useGame();
  const touch = useTouch();
  const [mode, setMode] = useState<'move' | 'wall'>('move');
  const [aims, setAims] = useState<Aims>();
  const [focus, setFocus] = useState<Position>();
  const sent = useRef<{ turn: number; time: number }>(null);
  const you = d.players.find((p) => p.id === s.youId);
  const turn = d.turnCount;
  const mine = d.phase === BarricadePhase.PLAYING && d.activeId === s.youId;
  const canAct = mine && state.conn === 'connected';
  const canWall = canAct && (you?.barricadesRemaining ?? 0) > 0;
  const canStep = canAct && (!touch || mode === 'move');
  const aim = canWall && aims?.turn === turn ? aims.wall : undefined;
  const step = canStep && aims?.turn === turn ? aims.step : undefined;
  const { walls, players, goal, gridSize } = d;
  const routes = useMemo(() => crownDistances(goal, walls, gridSize), [goal, walls, gridSize]);
  const steps = useMemo(() => canStep && you ? legalSteps(you, players, walls, gridSize) : new Map<string, Step>(), [canStep, you, players, walls, gridSize]);
  const preview = useMemo(() => aim ? previewWall(aim.wall, walls, players, goal, gridSize, s.youId, routes) : undefined, [aim, walls, players, goal, gridSize, s.youId, routes]);
  const focused = focus ?? steps.values().next().value ?? you?.position ?? goal;

  useEffect(() => {
    if (!aim || !canWall) return;
    const rotate = (e: globalThis.KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLElement && e.target.closest('input,textarea,[contenteditable]'))) return;
      if (e.key.toLowerCase() === 'r' && !e.repeat) {
        e.preventDefault();
        setAims({ turn, wall: flipped(aim) });
      }
      if (e.key === 'Escape') setAims(undefined);
    };
    window.addEventListener('keydown', rotate);
    return () => window.removeEventListener('keydown', rotate);
  }, [aim, turn, canWall]);

  function act(send: () => void) {
    const now = performance.now();
    if (sent.current?.turn === turn && now - sent.current.time < 750) return;
    sent.current = { turn, time: now };
    send();
    setMode('move');
    setAims(undefined);
  }

  function place(wall: Wall) {
    const check = aim && wallKey(wall) === wallKey(aim.wall) ? preview : previewWall(wall, walls, players, goal, gridSize, s.youId, routes);
    if (canWall && check?.legal) act(() => client.barricadePlaceWall(wall.orientation, wall.x, wall.y));
  }

  function pickTrack(track: Wall, pinned = false) {
    if (aim && wallKey(aim.track) === wallKey(track) && !!aim.pinned === pinned) return;
    setAims({ turn, wall: { track, wall: track, pinned } });
  }

  function trackAt(board: HTMLElement, x: number, y: number, wide = false) {
    const rect = board.getBoundingClientRect();
    return wallAt((x - rect.left) * gridSize / rect.width, (y - rect.top) * gridSize / rect.height, gridSize, wide);
  }

  function pointerClick(event: MouseEvent<HTMLDivElement>) {
    if (!canAct) return;
    const cell = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-barricade-cell]');
    const pointer = event.detail !== 0;
    if (canWall && pointer && (!touch || mode === 'wall')) {
      const track = trackAt(event.currentTarget, event.clientX, event.clientY, touch);
      if (track) {
        if (touch) pickTrack(track, true);
        else place(aim && wallKey(aim.track) === wallKey(track) ? aim.wall : track);
        return;
      }
    }
    if (aim?.pinned && !pointer && !touch) {
      place(aim.wall);
      return;
    }
    let move = cell?.dataset.barricadeCell ? steps.get(cell.dataset.barricadeCell) : undefined;
    if (!move && touch && pointer && canStep) {
      const rect = event.currentTarget.getBoundingClientRect();
      const width = rect.width / gridSize;
      const height = rect.height / gridSize;
      let closest = 22;
      for (const candidate of steps.values()) {
        const x = rect.left + (candidate.x + 0.5) * width;
        const y = rect.top + (candidate.y + 0.5) * height;
        const distance = Math.hypot(event.clientX - x, event.clientY - y);
        if (distance > closest) continue;
        move = candidate;
        closest = distance;
      }
    }
    if (!move) return;
    if (touch) setAims({ turn, step: move });
    else act(() => client.barricadeMove(move.x, move.y));
  }

  function onBoardKey(event: KeyboardEvent<HTMLDivElement>) {
    const cell = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-barricade-cell]');
    if (!cell) return;
    if (event.key.toLowerCase() === 'w' && canWall && !touch) {
      event.preventDefault();
      pickTrack({ x: Math.min(focused.x, gridSize - 2), y: Math.min(focused.y, gridSize - 2), orientation: 'h' }, true);
      return;
    }
    const x = focused.x + Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft');
    const y = focused.y + Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp');
    if (!event.key.startsWith('Arrow')) return;
    event.preventDefault();
    if (aim?.pinned && !touch) {
      const move = (wall: Wall): Wall => ({
        ...wall, x: Math.max(0, Math.min(gridSize - 2, wall.x + x - focused.x)),
        y: Math.max(0, Math.min(gridSize - 2, wall.y + y - focused.y)),
      });
      setAims({ turn, wall: { track: move(aim.track), wall: move(aim.wall), pinned: true } });
    } else {
      event.currentTarget.querySelector<HTMLButtonElement>(`[data-barricade-cell="${x},${y}"]`)?.focus();
    }
  }

  const rotate = () => aim && setAims({ turn, wall: flipped(aim) });
  const wallMode = touch && mode === 'wall' && canWall;
  const moveTitle = step?.kind === 'smash' ? 'Break through?' : step?.kind === 'jump' ? 'Make the jump?' : 'Take this step?';
  const rival = nameOf(s, d.activeId);
  const instruction = aim
    ? (preview?.legal ? 'Extra steps to the crown' : preview?.reason)
    : step ? `${cellName(step)}${sameCell(step, goal) ? ' · Crown' : ''}`
    : !canAct ? undefined
    : wallMode ? 'Tap the board to aim your wall.'
    : touch ? 'Tap a glowing tile to aim your move.'
    : canWall ? 'Step onto a glowing tile or click a gap to lay a wall.' : 'Step onto a glowing tile.';

  return (
    <Stage s={s} board
      info={{
        active: d.activeId && d.phase !== BarricadePhase.GAME_OVER ? [d.activeId] : [],
        clock: d.timer && d.settings.turnTimeoutSec ? { ...d.timer, totalMs: d.settings.turnTimeoutSec * 1000 } : null,
        detail: (seat) => {
          const p = players.find((player) => player.id === seat.id);
          if (!p) return null;
          const left = routes.get(posKey(p.position));
          return <span className="barricade-seat-detail">
            <span>{plural(p.barricadesRemaining, 'wall')}</span>
            {p.hammers > 0 && <span title={plural(p.hammers, 'hammer')}><Hammer aria-hidden="true" size={13} /> <span aria-label={plural(p.hammers, 'hammer')}>{p.hammers}</span></span>}
            <span>{left === undefined ? '—' : plural(left, 'step')}</span>
          </span>;
        },
      }}
      tray={
        <div className="barricade-tray" data-barricade-turn={canAct ? 'yours' : 'waiting'}>
          <div className="barricade-prompt">
            <Prompt title={aim
              ? preview?.legal
                ? <span className="barricade-detours">{preview.costs.map((p) => <span key={p.id} title={`${p.name} needs ${plural(p.extra, 'extra step')}`}><i style={{ background: colorHex(players.find((player) => player.id === p.id)!.color) }} /><span>{p.name}</span> <b>+{p.extra}</b></span>)}</span>
                : 'That wall won’t fit'
              : step ? moveTitle
              : d.phase === BarricadePhase.GAME_OVER ? (d.winnerId === s.youId ? 'You got it!' : `${nameOf(s, d.winnerId)} got it!`)
              : d.phase === BarricadePhase.PAUSED ? 'Game paused'
              : canAct ? 'Your turn' : mine ? 'Reconnecting…' : `Waiting for ${rival}`}>
              {instruction}
              {canWall && !touch && aim && <span className="barricade-desktop-hint"> · <kbd>R</kbd> rotates</span>}
            </Prompt>
          </div>
          {touch && <div className="barricade-touch-controls">
            {canAct && <>
              {wallMode
                ? <button type="button" className="btn-secondary" onClick={() => { setMode('move'); setAims(undefined); }} aria-label="Move mode"><Footprints size={17} /> Move</button>
                : <button type="button" className="btn-secondary" disabled={!canWall} onClick={() => { setMode('wall'); setAims(undefined); }} aria-label="Wall mode"><PanelTop size={17} /> Wall</button>}
              {wallMode && <button type="button" className="btn-secondary barricade-rotate" disabled={!aim} onClick={rotate} aria-label="Rotate wall"><RotateCw size={17} /> <span>Rotate</span></button>}
              {wallMode
                ? <button type="button" className="btn-primary" disabled={!aim || !preview?.legal} onClick={() => aim && place(aim.wall)}>Place</button>
                : <button type="button" className="btn-primary" disabled={!step} onClick={() => { if (step) act(() => client.barricadeMove(step.x, step.y)); }}>{step?.kind === 'smash' ? 'Smash' : 'Move here'}</button>}
            </>}
          </div>}
        </div>
      }
    >
      <Board
        s={s} d={d} focused={focused} steps={steps} aimedStep={step}
        ghost={aim ? { wall: aim.wall, legal: !!preview?.legal, color: colorHex(you?.color ?? '') } : undefined}
        onFocusCell={setFocus}
        events={{
          onClick: pointerClick, onKeyDown: onBoardKey,
          onPointerMove: (e) => {
            if (touch || !canWall || aim?.pinned || e.pointerType === 'touch') return;
            const track = trackAt(e.currentTarget, e.clientX, e.clientY);
            if (track) pickTrack(track);
            else if (aim) setAims(undefined);
          },
          onPointerLeave: () => { if (aim && !aim.pinned) setAims(undefined); },
          onContextMenu: (e) => { if (aim && !touch) { e.preventDefault(); rotate(); } },
        }}
      />
      {d.phase === BarricadePhase.PLAYING && <TurnCue when={mine} text="Your turn!" />}
    </Stage>
  );
}

function flipped(aim: WallAim): WallAim {
  return { ...aim, wall: { ...aim.wall, orientation: aim.wall.orientation === 'h' ? 'v' : 'h' } };
}
