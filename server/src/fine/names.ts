import { shuffle } from '../table.js';

// Each spoken word belongs to exactly one slot. Keep every slot distinct even
// when an eight-person crew exhausts the pool and uses the whole submarine.
const parts = [
  [
    ['Soup', 'Valve'], ['Moral', 'Compass'], ['Left', 'Bilge'], ['Fuzzy', 'Radar'],
    ['Velvet', 'Winch'], ['Brass', 'Funnel'], ['Pepper', 'Gauge'], ['Carrot', 'Pedal'],
    ['Lucky', 'Clutch'], ['Cosmic', 'Anchor'], ['Damp', 'Kettle'], ['Junior', 'Gearbox'],
    ['Pillow', 'Lever'], ['Sunday', 'Spring'], ['Butter', 'Rudder'], ['Royal', 'Sprocket'],
  ],
  [
    ['Whale', 'Doorbell'], ["Captain's", 'Biscuit'], ['Pickle', 'Crank'], ['Pocket', 'Sundial'],
    ['Hamster', 'Hoist'], ['Opera', 'Bucket'], ['Banana', 'Magnet'], ['Spooky', 'Gong'],
    ['Denim', 'Propeller'], ['Birthday', 'Griddle'], ['Robot', 'Boot'], ['Tinfoil', 'Whistle'],
    ['Yodel', 'Tank'], ['Laundry', 'Hatch'], ['Goblin', 'Brake'], ['Mustard', 'Lantern'],
  ],
  [
    ['Emergency', 'Trombone'], ['Invisible', 'Custard'], ['Jellyfish', 'Plunger'], ['Phantom', 'Megaphone'],
    ['Grumpy', 'Turnip'], ['Pancake', 'Dispenser'], ['Forbidden', 'Kazoo'], ['Suspicious', 'Toast'],
    ['Soggy', 'Typewriter'], ['Moon', 'Parachute'], ['Quantum', 'Maraca'], ['Fossil', 'Teapot'],
    ['Disco', 'Marmalade'], ['Thunder', 'Tutu'], ['Plankton', 'Wig'], ['Upside', 'Jukebox'],
  ],
] as const;

export function fineNames(rng: () => number, dive: number, count: number): string[] {
  const namesByDepth = parts.map((tier) => {
    const nouns = tier.map(([, noun]) => noun);
    // Keep the written combinations in regular rotation, with two alternate mixes.
    const shift = Math.floor(rng() * 3);
    return shuffle(rng, tier.map(([adjective], index) => {
      const noun = nouns[(index + shift) % nouns.length]!;
      return adjective.length + noun.length < 20 ? adjective + ' ' + noun : noun;
    }));
  });
  const depth = Math.min(2, Math.floor((dive - 1) / 2));
  const priority = [...namesByDepth.slice(depth), ...namesByDepth.slice(0, depth).reverse()];
  return shuffle(rng, priority.flat().slice(0, count));
}

export const FINE_BUTTON_VERBS = ['Press', 'Smack', 'Tickle', 'Poke', 'Lick', 'Boop', 'Pat', 'Bonk'] as const;
