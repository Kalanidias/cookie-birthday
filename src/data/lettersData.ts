export type KeepsakeCardId =
  | 'happy-24th'
  | 'team-radio-p1'
  | 'miss-munchkin'
  | 'pit-stop-coupons';

export interface BirthdayLetter {
  id: Exclude<KeepsakeCardId, 'pit-stop-coupons'>;
  envelopeTag: string;
  title: string;
  subtitle: string;
  badgeLabel: string;
  accentColor: 'gold' | 'crimson' | 'champagne';
  salutation: string;
  paragraphs: readonly string[];
  signOff: string;
  signature: string;
}

export interface PitStopCoupon {
  id: string;
  code: string;
  title: string;
  description: string;
  validityLabel: string;
}

/**
 * All Scene 5 letters and coupons live here so you can customize any message,
 * salutation, signature, or birthday perk in one clean place.
 */
export const BIRTHDAY_LETTERS: readonly BirthdayLetter[] = [
  {
    id: 'happy-24th',
    envelopeTag: 'ENVELOPE 01 // LAP 24',
    title: 'Happy 24th Birthday',
    subtitle: 'A keepsake letter for your newest lap around the sun.',
    badgeLabel: '24',
    accentColor: 'gold',
    salutation: 'Dearest Cookie,',
    paragraphs: [
      'Happy 24th birthday to my favorite person in the whole world. Turning 24 feels like the start of an exciting new championship season, and nobody deserves a year filled with calm mornings, big wins, and endless laughter more than you.',
      'Since the very first day we started talking, you have brought so much warmth, steady kindness, and quiet joy into my life. I love the way you think, the way you care so genuinely, and the way even the simplest conversation with you makes an ordinary day feel special.',
      'I am endlessly proud of the person you are becoming. May year 24 bring you new adventures, effortless peace of mind, and every good thing your heart has been wishing for. Thank you for being you, Cookie.',
    ],
    signOff: 'With all my love, always,',
    signature: 'Munchkin',
  },
  {
    id: 'team-radio-p1',
    envelopeTag: 'ENVELOPE 02 // TEAM RADIO',
    title: "Team Radio: Why You're My P1",
    subtitle: 'Copy, Cookie — purple sectors in every single category.',
    badgeLabel: 'P1',
    accentColor: 'crimson',
    salutation: 'Radio check — loud and clear, Cookie,',
    paragraphs: [
      'Just jumping on team radio to let you know the telemetry is in, and you have taken pole position by a full lap. From your sense of humor to your patience and thoughtfulness, you set purple sectors without even trying.',
      'Even on the chaotic days when the weather shifts out of nowhere, you stay calm on the racing line and somehow know the exact thing to say to make me smile. That kind of steady energy is rare, and I appreciate every second of it.',
      'No matter what the calendar looks like this year, consider this your official championship trophy: you are effortlessly, indisputably P1 in my world. Simply lovely.',
    ],
    signOff: 'P1, Cookie. P1.',
    signature: 'Your #1 Race Engineer, Munchkin',
  },
  {
    id: 'miss-munchkin',
    envelopeTag: 'ENVELOPE 03 // KEEP CLOSE',
    title: 'Open When You Miss Munchkin',
    subtitle: 'A cozy pocket note whenever you want a quick smile.',
    badgeLabel: 'XO',
    accentColor: 'champagne',
    salutation: 'Hey Cookie,',
    paragraphs: [
      'If you opened this envelope, pause for five seconds, drop your shoulders, and take a slow breath. I hope this little note feels like a warm hug waiting right in your pocket whenever you need one.',
      'Remember that even on busy, tiring, or quiet days, Munchkin is always in your corner cheering you on—probably smiling at something funny you said earlier and saving the next story to tell you.',
      'Grab your favorite snack, put on something cozy, and message or call me whenever you feel like talking. You never have to wait for a reason—I am always happy to hear from you.',
    ],
    signOff: 'Sending the biggest hug,',
    signature: 'Munchkin',
  },
];

export const PIT_STOP_COUPONS_META = {
  id: 'pit-stop-coupons' as const,
  tag: 'PADDOCK PASS // PERKS',
  title: 'Pit Stop Coupons / Birthday Perks',
  subtitle: 'Tap to open your VIP birthday perks and stamp them claimed anytime.',
} as const;

export const PIT_STOP_COUPONS: readonly PitStopCoupon[] = [
  {
    id: 'movie-or-f1-pick',
    code: 'PIT-01',
    title: 'Veto-Free Movie or F1 Watch Pick',
    description:
      'Complete pit-wall control over our next movie night, comfort rewatch, or Grand Prix session.',
    validityLabel: 'Valid anytime • No expiry',
  },
  {
    id: 'favorite-snack-treat',
    code: 'PIT-02',
    title: 'Favorite Dessert & Snack Run',
    description:
      'Redeemable for your favorite sweet treat, fresh cookies, or comfort snack—zero debate.',
    validityLabel: 'Valid anytime • No expiry',
  },
  {
    id: 'cozy-hangout-pass',
    code: 'PIT-03',
    title: 'Undivided Cozy Hangout Pass',
    description:
      'Long uninterrupted call, chill hangout, or late-night ramble whenever you want extra Munchkin time.',
    validityLabel: 'Valid anytime • No expiry',
  },
  {
    id: 'paddock-wildcard',
    code: 'PIT-04',
    title: 'Championship Wildcard Birthday Wish',
    description:
      'One custom birthday perk of your choice—pre-approved directly from your pit wall.',
    validityLabel: 'Valid anytime • No expiry',
  },
];
