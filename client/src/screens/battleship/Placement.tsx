import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Check, RotateCw, Shuffle } from 'lucide-react';
import { BATTLESHIP_FLEET_DEF, type BattleshipShipPlacement, type BattleshipSnapshot, type Position, type RoomSnapshot } from '@whoami/shared';
import { colorHex } from '../../lib/view';
import { play } from '../../lib/sound';
import { useGame } from '../../lib/store';
import { Prompt, Stage } from '../../ui/Stage';
import { ShipPreview } from './Art';
import { locateCell, Sea, shipAt, stepCell } from './Sea';
import { canPlace, coordinate, fleetReady, onBoard, shipCells, shuffledFleet } from './rules';

interface Drag {
  ship: BattleshipShipPlacement;
  pointer: number;
  startX: number;
  startY: number;
  grip: number;
  fromDock: boolean;
  directPlace: boolean;
  repeat: boolean;
  moved: boolean;
}

export function Placement({ s, d }: { s: RoomSnapshot; d: BattleshipSnapshot }) {
  const { client } = useGame();
  const mine = d.players.find((p) => p.id === s.youId);
  const [fleet, setFleet] = useState<BattleshipShipPlacement[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [preview, setPreview] = useState<BattleshipShipPlacement | null>(null);
  const [outside, setOutside] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<Drag | null>(null);
  const grid = useRef<SVGRectElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const hover = useRef<Position | null>(null);
  const ready = !!mine?.ready;
  const locked = ready || s.phase === 'PAUSED';
  const color = mine?.color ?? 'sky';
  const invalid = !!preview && !canPlace(preview, fleet);
  const ships = ready ? mine?.ships ?? [] : fleet;

  function select(id: string) {
    const def = BATTLESHIP_FLEET_DEF.find((ship) => ship.id === id)!;
    const placed = fleet.find((ship) => ship.id === id);
    const ship = placed ?? { ...def, x: 0, y: 0, orientation: 'h' as const };
    setSelected(id);
    setPreview(ship);
    return ship;
  }

  function commit(ship: BattleshipShipPlacement) {
    setPreview(ship);
    if (!canPlace(ship, fleet)) {
      play('wrong');
      return;
    }
    setFleet((prev) => [...prev.filter((other) => other.id !== ship.id), ship]);
    setPreview(null);
    play('lock');
  }

  function pick(e: PointerEvent<HTMLElement>, ship: BattleshipShipPlacement, fromDock: boolean, grip = 0, directPlace = false) {
    if (locked || e.button !== 0 || drag.current) return;
    grid.current?.closest<HTMLDivElement>('.bs-sea')?.focus({ preventScroll: true });
    field.current?.setPointerCapture(e.pointerId);
    drag.current = { ship, fromDock, pointer: e.pointerId, startX: e.clientX, startY: e.clientY, grip, moved: false, directPlace, repeat: fromDock && selected === ship.id };
    setSelected(ship.id);
    setPreview(fromDock ? null : ship);
    setOutside(fromDock ? { x: e.clientX, y: e.clientY } : null);
    play('tap');
    e.preventDefault();
  }

  function snapped(current: Drag, point: Position) {
    const { ship, grip } = current;
    return { ...ship, x: point.x - (ship.orientation === 'h' ? grip : 0), y: point.y - (ship.orientation === 'v' ? grip : 0) };
  }

  function track(e: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || current.pointer !== e.pointerId) return;
    current.moved ||= Math.hypot(e.clientX - current.startX, e.clientY - current.startY) >= 5;
    if (!current.moved) return;
    const point = locateCell(grid.current, e.clientX, e.clientY);
    hover.current = point && onBoard(point) ? point : null;
    setPreview(hover.current ? snapped(current, hover.current) : null);
    setOutside(hover.current ? null : { x: e.clientX, y: e.clientY });
  }

  function end(e: PointerEvent<HTMLDivElement>, canceled = false) {
    const current = drag.current;
    if (!current || current.pointer !== e.pointerId) return;
    drag.current = null;
    setOutside(null);
    if (canceled || locked) { setPreview(null); return; }
    const point = locateCell(grid.current, e.clientX, e.clientY);
    if (point && onBoard(point)) {
      const next = snapped(current, point);
      if (current.moved || current.fromDock || current.directPlace) commit(next);
      else commit({ ...current.ship, orientation: current.ship.orientation === 'h' ? 'v' : 'h' });
    } else if (current.fromDock && !current.moved) {
      if (current.repeat) setPreview({ ...current.ship, orientation: current.ship.orientation === 'h' ? 'v' : 'h' });
      else select(current.ship.id);
    }
    else setPreview(null);
    hover.current = null;
  }

  function rotate() {
    if (locked || !selected) return;
    const current = drag.current;
    const placed = fleet.find((ship) => ship.id === selected);
    const ship = current?.ship ?? preview ?? placed;
    if (!ship) return;
    const next = { ...ship, orientation: ship.orientation === 'h' ? 'v' as const : 'h' as const };
    if (current) {
      current.ship = next;
      if (hover.current) setPreview(snapped(current, hover.current));
    } else if (placed && !preview) commit(next);
    else setPreview(next);
    play('tap');
  }

  function keyboard(e: KeyboardEvent) {
    if (locked || !selected) return;
    const ship = preview ?? fleet.find((other) => other.id === selected);
    if (e.key.toLowerCase() === 'r') {
      e.preventDefault();
      rotate();
    } else if (ship && (e.key !== 'Enter' || e.target === e.currentTarget || (e.target as Element).classList.contains('bs-sea'))) {
      const next = stepCell(ship, e.key);
      if (next) {
        e.preventDefault();
        setPreview({ ...ship, ...next });
      } else if (e.key === 'Enter') {
        e.preventDefault();
        commit(ship);
      }
    }
  }

  const outstanding = d.players.filter((p) => !p.ready && p.connected).map((p) => p.id);
  const focusShip = selected && BATTLESHIP_FLEET_DEF.find((ship) => ship.id === selected);
  return <Stage s={s} info={{
    active: outstanding,
    clock: d.timer ? { ...d.timer, totalMs: 90_000 } : null,
    detail: (p) => d.players.find((p0) => p0.id === p.id)?.ready ? <span className="bs-ready"><Check size={13} /> Ready</span> : <span className="text-sm">Docking</span>,
    mood: (p) => outstanding.includes(p.id) ? 'think' : 'smug',
  }} tray={
    <div className="bs-tray-row bs-placement-tray">
      <Prompt title={ready ? 'Fleet ready' : 'Place your fleet'}>
        {ready ? 'Waiting for the other captains.' : invalid ? 'That ship won’t fit here.' : preview ? `${preview.name} · ${coordinate(preview)}` : `${ships.length} of 5 ships in the water`}
      </Prompt>
      {!ready && <div className="bs-tray-actions">
        <button type="button" className="btn-secondary bs-control" onClick={() => { setFleet(shuffledFleet()); setPreview(null); setSelected(null); play('whoosh'); }} disabled={locked}><Shuffle size={17} /> Shuffle</button>
        <button type="button" className="btn-primary bs-control" disabled={locked || !fleetReady(fleet)} onClick={() => { client.battleshipPlaceShips(fleet); play('lock'); }}><Check size={18} /> Ready</button>
      </div>}
    </div>
  }>
    <div className="bs-table">
      <div className="bs-placement" ref={field} onKeyDown={keyboard} onPointerMove={track}
        onPointerUp={end} onPointerCancel={(e) => end(e, true)} onLostPointerCapture={(e) => end(e, true)}>
        <div className="bs-placement-sea">
          <Sea id={s.youId} name="Your placement grid" color={color} ships={preview ? ships.filter((ship) => ship.id !== preview.id) : ships}
            gridRef={grid} editing={!locked} ghost={preview} aim={preview && onBoard(preview) ? preview : null}
            footprint={preview ? shipCells(preview).filter(onBoard) : []} invalid={invalid}
            onPointerDown={locked ? undefined : (e) => {
              const point = locateCell(grid.current, e.clientX, e.clientY);
              if (!point || !onBoard(point)) return;
              const placed = shipAt(fleet, point);
              if (placed) {
                const grip = placed.orientation === 'h' ? point.x - placed.x : point.y - placed.y;
                pick(e, placed, false, grip);
              } else {
                const def = BATTLESHIP_FLEET_DEF.find((ship) => ship.id === selected);
                if (def) {
                  const previous = preview ?? fleet.find((ship) => ship.id === selected);
                  pick(e, { ...def, ...point, orientation: previous?.orientation ?? 'h' }, false, 0, true);
                }
              }
            }}
          />
        </div>
        <div className="bs-dock">
          <div className="bs-dock-head">
            <div>
              <h2>Dry dock</h2>
              <p className="bs-dock-help">{ready ? 'All ships deployed' : 'Drag onto the water'}</p>
            </div>
            {!ready && <button type="button" className="btn-secondary bs-rotate bs-control" title="Rotate ship (R)" aria-label="Rotate ship" disabled={locked || !selected} onClick={rotate}><RotateCw size={18} /><span>Rotate</span></button>}
          </div>
          <div className="bs-dock-ships" role="group" aria-label="Ships">
            {BATTLESHIP_FLEET_DEF.map((ship) => {
              const placed = ships.find((other) => other.id === ship.id);
              const picked = selected === ship.id;
              return <button key={ship.id} type="button" aria-label={`${ship.name}, ${placed ? 'deployed' : `${ship.size} cells`}`}
                aria-pressed={picked} disabled={locked} className="bs-dock-ship" data-deployed={!!placed}
                onClick={(e) => {
                  if (e.detail !== 0) return;
                  select(ship.id);
                  grid.current?.closest<HTMLDivElement>('.bs-sea')?.focus({ preventScroll: true });
                }}
                onPointerDown={(e) => pick(e, (picked ? preview : null) ?? placed ?? { ...ship, x: 0, y: 0, orientation: 'h' }, true)}>
                <ShipPreview ship={ship} color={colorHex(color)} />
                <span>{ship.name}{placed && <Check size={13} aria-hidden="true" />}</span>
              </button>;
            })}
          </div>
        </div>
        {outside && focusShip && <div className="bs-drag-ship" style={{ left: outside.x, top: outside.y, width: focusShip.size * 29 }}><ShipPreview ship={focusShip} color={colorHex(color)} /></div>}
      </div>
    </div>
  </Stage>;
}
