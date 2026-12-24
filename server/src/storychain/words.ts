/**
 * Words to smuggle into a line: odd enough to be a challenge, ordinary enough to hide.
 * Suffixes count as a match, so avoid words that begin an unrelated one ("badge" would match "badger").
 */
export const SMUGGLE_WORDS: readonly string[] = [
  // Kitchen and food
  'teapot', 'gravy', 'pickle', 'noodle', 'mustard', 'turnip', 'cabbage', 'waffle', 'pretzel', 'custard',
  'marmalade', 'spatula', 'ladle', 'toaster', 'crouton', 'dumpling', 'lentil', 'walnut', 'radish', 'biscuit',
  'omelette', 'pancake', 'vinegar', 'cinnamon', 'syrup', 'meringue', 'sardine', 'anchovy', 'garlic', 'yogurt',
  'coconut', 'apricot', 'celery', 'pudding', 'leftovers', 'napkin', 'kettle',
  // Animals
  'pigeon', 'walrus', 'ferret', 'otter', 'hamster', 'lobster', 'badger', 'pelican', 'hedgehog', 'gerbil',
  'flamingo', 'raccoon', 'ostrich', 'beetle', 'donkey', 'squirrel', 'weasel', 'penguin',
  'tortoise', 'spaniel', 'poodle', 'llama', 'jellyfish', 'mosquito', 'parrot', 'octopus',
  // Clothes and body
  'velvet', 'elbow', 'cardigan', 'mitten', 'sandal', 'suspenders', 'sequin', 'zipper', 'corduroy', 'denim',
  'eyebrow', 'kneecap', 'nostril', 'dimple', 'freckle', 'mustache', 'ponytail', 'earlobe', 'toenail', 'wrinkle',
  'bathrobe', 'raincoat', 'necktie', 'monocle', 'bracelet', 'apron', 'pajamas', 'shoelace', 'armpit', 'whisker',
  // Things around the house
  'cushion', 'doorknob', 'mattress', 'curtain', 'lampshade', 'bathtub', 'sponge', 'bucket', 'ladder', 'stapler',
  'envelope', 'umbrella', 'suitcase', 'scissors', 'candle', 'wardrobe', 'drawer', 'thimble', 'broomstick', 'lightbulb',
  'keyhole', 'hammock', 'padlock', 'tweezers', 'magnet', 'calendar', 'postcard', 'shampoo', 'toothpaste', 'blender',
  // Music and play
  'trombone', 'accordion', 'banjo', 'tambourine', 'kazoo', 'xylophone', 'karaoke', 'puppet', 'trampoline', 'juggler',
  'balloon', 'confetti', 'scooter', 'unicycle', 'dominoes', 'yodel', 'ballet', 'snorkel', 'bowling', 'origami',
  // Out and about
  'elevator', 'escalator', 'roundabout', 'windmill', 'lighthouse', 'chimney', 'scarecrow', 'caravan', 'submarine',
  'gondola', 'tractor', 'cactus', 'puddle', 'pebble', 'icicle', 'swamp', 'volcano', 'meadow',
  'mailbox', 'fountain', 'basement', 'balcony', 'greenhouse', 'laundromat', 'aquarium', 'casino', 'bakery', 'dungeon',
  // People and paperwork
  'lawsuit', 'dentist', 'plumber', 'landlord', 'librarian', 'referee', 'accountant', 'wizard', 'pirate', 'butler',
  'coupon', 'receipt', 'invoice', 'mortgage', 'passport', 'homework', 'blueprint', 'alibi', 'ransom',
  'souvenir', 'raffle', 'jackpot', 'warranty', 'paperwork',
  // Describing words
  'soggy', 'crooked', 'fluffy', 'purple', 'wobbly', 'dusty', 'suspicious', 'grumpy', 'lukewarm', 'squeaky',
  'sticky', 'crunchy', 'invisible', 'nervous', 'haunted', 'elegant', 'sleepy', 'clumsy', 'expired',
  // Doing words
  'sneeze', 'whistle', 'hiccup', 'mumble', 'yawn', 'tiptoe', 'shrug', 'borrow', 'applaud', 'snore',
  'stumble', 'giggle',
];
