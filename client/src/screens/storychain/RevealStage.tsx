import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BookOpen, Copy, FastForward, RotateCcw } from 'lucide-react';
import {
  findWord,
  storyTokens,
  type EmoteId,
  type RoomSnapshot,
  type StorychainSentence,
  type StorychainSnapshot,
} from '@whoami/shared';
import { CopyButton } from '../../components/ui';
import { play } from '../../lib/sound';
import { SPRING } from '../../ui/controls';
import { Finale } from '../../ui/Finale';
import { Piece } from '../../ui/Piece';
import { Prompt, Stage } from '../../ui/Stage';
import { useGame } from '../../lib/store';
import {
  LineReactions,
  PAPER_INK,
  PAPER_INK_SOFT,
  PaperSheet,
  WordStamp,
  inkColor,
  listNames,
} from './paper';

const READING_STEP_MS = 2600;
const STAMP_DELAY_MS = 650;

function formatStory(s: RoomSnapshot, sc: StorychainSnapshot): string {
  const parts: string[] = [];
  if (sc.prompt) parts.push(`Opening: "${sc.prompt}"`);
  for (const l of sc.sentences) {
    const tag = sc.settings.smuggle && l.smuggled ? ` [secret: ${l.smuggled}]` : '';
    parts.push(`${l.authorName}: ${l.text}${tag}`);
  }
  const names = s.players.map((p) => p.name);
  parts.push(`— Written by ${listNames(names)} on Playdeck (${sc.sentences.length} lines, ${sc.wordCount} words)`);
  return parts.join('\n\n');
}

function RevealedLine({
  s,
  line,
  smuggle,
  stamped,
  onReact,
}: {
  s: RoomSnapshot;
  line: StorychainSentence;
  smuggle: boolean;
  stamped: boolean;
  onReact: (sentenceId: string, emote: EmoteId) => void;
}) {
  const tokens = useMemo(() => storyTokens(line.text), [line.text]);
  const smuggleIdx = smuggle && line.smuggled ? findWord(line.text, line.smuggled) : -1;
  const caughtBy = (line.spottedBy ?? [])
    .map((id) => s.players.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  const caught = caughtBy.length > 0;
  const ink = inkColor(line.authorColor);
  const othersExist = s.players.some((p) => p.id !== line.authorId);

  return (
    <motion.li
      initial={{ opacity: 0, y: 18, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={SPRING}
      className="py-4 first:pt-1 last:pb-1"
    >
      <div className="mb-1.5 flex items-center gap-2">
        <Piece color={line.authorColor} size={28} mood={smuggle && stamped ? (caught ? 'wow' : 'smug') : 'happy'} />
        <span className="text-sm font-extrabold" style={{ color: ink }}>
          {line.authorId === s.youId ? 'You' : line.authorName}
        </span>
      </div>

      <p className="pl-9 text-[18px] font-semibold leading-[1.7] sm:text-[20px]" style={{ color: ink }}>
        {tokens.map((tok, i) => (
          <span key={i}>
            {i === smuggleIdx && stamped ? (
              <WordStamp color={line.authorColor} caught={caught}>
                {tok}
              </WordStamp>
            ) : (
              tok
            )}
            {i < tokens.length - 1 ? ' ' : ''}
          </span>
        ))}
      </p>

      {/* Who caught it / who got fooled */}
      {smuggle && line.smuggled && stamped && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="mt-2 flex flex-wrap items-center gap-2 pl-9 text-sm font-bold"
          style={{ color: PAPER_INK_SOFT }}
        >
          {caught ? (
            <>
              <span className="flex items-center -space-x-1.5">
                {caughtBy.map((p) => (
                  <Piece key={p.id} color={p.color} size={22} mood="laugh" />
                ))}
              </span>
              <span style={{ color: '#166534' }}>
                Caught by {listNames(caughtBy.map((p) => (p.id === s.youId ? 'you' : p.name)))}
              </span>
            </>
          ) : othersExist ? (
            <span style={{ color: '#8a5800' }}>Fooled everyone!</span>
          ) : (
            <span>Secret word: {line.smuggled}</span>
          )}
        </motion.div>
      )}

      <div className="mt-2 pl-9">
        <LineReactions s={s} sentenceId={line.id} reactions={line.reactions} onReact={onReact} />
      </div>
    </motion.li>
  );
}

export function RevealStage({ s, sc }: { s: RoomSnapshot; sc: StorychainSnapshot }) {
  const { client } = useGame();
  const total = sc.sentences.length;
  const smuggle = sc.settings.smuggle;

  // Start the table reading at line 0; jump straight to finale if there are no lines.
  const [shownCount, setShownCount] = useState(total > 0 ? 1 : 0);
  const [stampedUpTo, setStampedUpTo] = useState(0);
  const [showFinale, setShowFinale] = useState(total === 0);
  const scrollRef = useRef<HTMLDivElement>(null);

  const handleReact = (sentenceId: string, emote: EmoteId) => {
    client.storychainReact(sentenceId, emote);
  };

  // Play the stamp + caught/fooled sound when the newest line gets stamped.
  useEffect(() => {
    if (showFinale || shownCount === 0 || stampedUpTo >= shownCount) return;
    const line = sc.sentences[shownCount - 1];
    if (!line) return;
    if (!smuggle || !line.smuggled) {
      setStampedUpTo(shownCount);
      return;
    }
    const t = setTimeout(() => {
      setStampedUpTo(shownCount);
      play('stamp');
      const caught = (line.spottedBy?.length ?? 0) > 0;
      setTimeout(() => play(caught ? 'right' : 'wrong'), 220);
    }, STAMP_DELAY_MS);
    return () => clearTimeout(t);
  }, [showFinale, shownCount, stampedUpTo, sc.sentences, smuggle]);

  // Auto-advance the reading every 2.6s.
  useEffect(() => {
    if (showFinale || total === 0) return;
    const t = setTimeout(() => {
      if (shownCount < total) {
        play('page');
        setShownCount((c) => c + 1);
      } else {
        setShowFinale(true);
      }
    }, READING_STEP_MS);
    return () => clearTimeout(t);
  }, [showFinale, shownCount, total]);

  // Keep reading scrolled to the newest line.
  useEffect(() => {
    if (!showFinale && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [shownCount, showFinale]);

  const skipAhead = () => {
    if (shownCount < total) {
      play('page');
      setStampedUpTo(shownCount);
      setShownCount(shownCount + 1);
    } else if (stampedUpTo < total) {
      setStampedUpTo(total);
      play('stamp');
    } else {
      setShowFinale(true);
    }
  };

  const showAllNow = () => {
    setStampedUpTo(total);
    setShownCount(total);
    setShowFinale(true);
  };

  const replayReading = () => {
    setShowFinale(false);
    setStampedUpTo(0);
    setShownCount(total > 0 ? 1 : 0);
  };

  const copyText = useMemo(() => formatStory(s, sc), [s, sc]);

  if (showFinale) {
    const scores = smuggle ? (sc.scores ?? []) : [];
    const best = scores.length ? Math.max(0, ...scores.map((x) => x.total)) : 0;
    const winnerIds = smuggle && best > 0 ? scores.filter((x) => x.total === best).map((x) => x.playerId) : [];
    const nameOf = (id: string) => (id === s.youId ? 'You' : (s.players.find((p) => p.id === id)?.name ?? 'Someone'));

    const title = !smuggle
      ? 'What a story!'
      : winnerIds.length === 0
        ? 'The story is out!'
        : winnerIds.length > 1
          ? 'It’s a tie!'
          : winnerIds[0] === s.youId
            ? 'Master smuggler!'
            : `${nameOf(winnerIds[0]!)} wins!`;

    const subtitle = !smuggle
      ? `${sc.sentences.length} ${sc.sentences.length === 1 ? 'line' : 'lines'}, ${sc.wordCount} words written together.`
      : winnerIds.length > 1
        ? `${listNames(winnerIds.map(nameOf))} tied on ${best}.`
        : `${sc.sentences.length} ${sc.sentences.length === 1 ? 'line' : 'lines'}, ${sc.wordCount} words.`;

    const rows = smuggle && scores.length > 0
      ? scores.map((x) => ({
          id: x.playerId,
          score: x.total,
          note: `Spotted ${x.spotted} · fooled ${x.fooled}`,
        }))
      : s.players.map((p) => ({
          id: p.id,
          note: `${p.roundScore} ${p.roundScore === 1 ? 'line' : 'lines'}`,
        }));

    return (
      <Finale s={s} winnerIds={winnerIds} title={title} subtitle={subtitle} rows={rows} again="Write another">
        <div className="mx-auto w-full max-w-2xl">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-2xl sm:text-3xl">The story</h2>
            <div className="flex items-center gap-2">
              {total > 0 && (
                <button type="button" className="btn-ghost" onClick={replayReading}>
                  <RotateCcw size={16} strokeWidth={2.5} /> Replay
                </button>
              )}
              <CopyButton
                text={copyText}
                className="btn-secondary"
                label={<><Copy size={16} strokeWidth={2.6} /> Copy story</>}
              />
            </div>
          </div>

          <PaperSheet tilt={0} ruled={false}>
            <div className="px-5 pb-6 pt-5 sm:px-8 sm:pt-6">
              {sc.prompt && (
                <p
                  className="mb-4 pb-3 text-[15px] italic leading-relaxed"
                  style={{ color: PAPER_INK_SOFT, borderBottom: '1.5px dashed rgba(98, 80, 58, 0.28)' }}
                >
                  “{sc.prompt}”
                </p>
              )}
              {total === 0 ? (
                <p className="py-4 text-center italic" style={{ color: PAPER_INK_SOFT }}>
                  Nobody wrote a single line!
                </p>
              ) : (
                <ol className="flex flex-col divide-y divide-black/10" aria-label="Finished story">
                  {sc.sentences.map((line) => (
                    <RevealedLine
                      key={line.id}
                      s={s}
                      line={line}
                      smuggle={smuggle}
                      stamped={true}
                      onReact={handleReact}
                    />
                  ))}
                </ol>
              )}
            </div>
          </PaperSheet>
        </div>
      </Finale>
    );
  }

  return (
    <Stage
      s={s}
      info={{
        mood: (p) => {
          const cur = sc.sentences[shownCount - 1];
          if (!cur || stampedUpTo < shownCount) return 'wow';
          if (cur.authorId === p.id) return (cur.spottedBy?.length ?? 0) > 0 ? 'cry' : 'smug';
          return cur.spottedBy?.includes(p.id) ? 'laugh' : 'idle';
        },
        detail: (p) => {
          if (!smuggle || !sc.scores) return undefined;
          const x = sc.scores.find((r) => r.playerId === p.id);
          return x ? `${x.total} pts` : undefined;
        },
      }}
      tray={
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Prompt title={smuggle ? 'Unmasking the story' : 'Reading the story'}>
            Line {shownCount} of {total} · tap the page to skip ahead
          </Prompt>
          <div className="flex items-center gap-2">
            <button type="button" className="btn-secondary" onClick={skipAhead}>
              <FastForward size={17} strokeWidth={2.6} />
              {shownCount < total ? 'Next line' : 'See scores'}
            </button>
            <button type="button" className="btn-ghost" onClick={showAllNow}>
              <BookOpen size={17} strokeWidth={2.6} />
              Show all
            </button>
          </div>
        </div>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col items-center px-3 py-2 sm:px-6 sm:py-4">
        <div className="flex min-h-0 w-full max-w-2xl flex-1 flex-col">
          <PaperSheet tilt={0} ruled={false} className="min-h-0 flex-1">
            <div
              ref={scrollRef}
              onClick={skipAhead}
              role="button"
              tabIndex={0}
              aria-label="Advance reading"
              onKeyDown={(e) => {
                if (e.target === e.currentTarget && (e.key === ' ' || e.key === 'Enter')) {
                  e.preventDefault();
                  skipAhead();
                }
              }}
              className="flex min-h-0 flex-1 cursor-pointer flex-col overflow-y-auto px-5 pb-6 pt-5 sm:px-8 sm:pt-6"
            >
              <div className="mb-3 flex items-center justify-between gap-2 pb-2" style={{ borderBottom: '2px solid rgba(29,19,32,0.1)' }}>
                <h2 className="font-display text-2xl sm:text-3xl" style={{ color: PAPER_INK }}>
                  Reading aloud
                </h2>
                <span className="numerals text-sm font-bold" style={{ color: PAPER_INK_SOFT }}>
                  {shownCount} / {total}
                </span>
              </div>

              {sc.prompt && (
                <p
                  className="mb-4 pb-3 text-[15px] italic leading-relaxed"
                  style={{ color: PAPER_INK_SOFT, borderBottom: '1.5px dashed rgba(98, 80, 58, 0.28)' }}
                >
                  “{sc.prompt}”
                </p>
              )}

              <ol className="flex flex-col divide-y divide-black/10" aria-label="Story reading">
                <AnimatePresence initial={false}>
                  {sc.sentences.slice(0, shownCount).map((line, i) => (
                    <RevealedLine
                      key={line.id}
                      s={s}
                      line={line}
                      smuggle={smuggle}
                      stamped={stampedUpTo > i}
                      onReact={handleReact}
                    />
                  ))}
                </AnimatePresence>
              </ol>
            </div>
          </PaperSheet>
        </div>
      </div>
    </Stage>
  );
}
