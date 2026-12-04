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
  body: string;
  closing: string;
}

export interface PitStopCoupon {
  id: string;
  category: string;
  title: string;
  description: string;
  validityLabel: string;
}

/**
 * Scene 5 keepsake letters and Pit Stop Coupons.
 */
export const BIRTHDAY_LETTERS: readonly BirthdayLetter[] = [
  {
    id: 'happy-24th',
    envelopeTag: 'ENVELOPE 01 // LAP 24',
    title: 'Happy 24th Birthday',
    subtitle: 'A keepsake letter for your newest lap around the sun.',
    badgeLabel: '24',
    accentColor: 'gold',
    salutation: 'My dearest Cookie, ♥️',
    body: `Happy 24th birthday to my favorite person in the whole world! Turning 24 feels like the start of a whole new championship season for you, and honestly, nobody deserves a year filled with calm mornings, big wins, and endless laughter more than you do.

Since the very first day we started talking, you've brought so much warmth, kindness, and happiness into my life. You are truly the most amazing human being. I love the way you think, the way you care so deeply for the people you love, and how even the simplest conversation with you makes an ordinary day feel so special.

Seeing you thrive and grow makes me endlessly proud of the person you're becoming. I hope year 24 brings you new adventures, peace of mind, and all the good things your heart has been wishing for. Thank you for just being you, Cookie.

I love you to infinity and beyond! ♥️`,
    closing: `Always yours,
Your sweet little cute munchkin 😘♥️`,
  },
  {
    id: 'team-radio-p1',
    envelopeTag: 'ENVELOPE 02 // TEAM RADIO',
    title: "Team Radio: Why You're My P1",
    subtitle: 'Copy, Cookie — purple sectors in every single category.',
    badgeLabel: 'P1',
    accentColor: 'crimson',
    salutation: 'Radio check — loud and clear, Cookie! 🏎️💨',
    body: `Just jumping on team radio to let you know the telemetry is in, and you've officially taken pole position by a full lap. From your sense of humor to your patience and how thoughtful you always are, you set purple sectors without even trying.

Even on the chaotic days when everything shifts out of nowhere, you stay so calm on the racing line and somehow always know the exact right thing to say to make me smile. That kind of steady energy is so rare, and I appreciate every single second of it.

No matter what this year looks like, consider this your official championship trophy: you are effortlessly P1 in my world. Simply lovely. 😉

P1, Cookie. P1. 🏆♥️`,
    closing: `Your #1 Race Engineer,
Munchkin 😘`,
  },
  {
    id: 'miss-munchkin',
    envelopeTag: 'ENVELOPE 03 // KEEP CLOSE',
    title: 'Open When You Miss Munchkin',
    subtitle: 'A cozy pocket note whenever you want a quick smile.',
    badgeLabel: 'XO',
    accentColor: 'champagne',
    salutation: 'Hey my Cookie, 🤍',
    body: `If you opened this envelope, pause for five seconds, drop your shoulders, and take a slow, deep breath. I hope this little note feels like a warm hug waiting right here whenever you need one.

Even though we may be miles apart, remember that your Munchkin is always in your corner cheering you on—probably smiling at something funny you said earlier and saving up the next story to tell you.

Grab your favorite snack, put on something cozy, and text or call me whenever you feel like talking. You never need a reason—I'm always, always so happy to hear from you.

Sending you the biggest, tightest hug from all the way here! 🥰`,
    closing: `Love you so much,
Your sweet little cute munchkin ♥️`,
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
    id: 'movie-watch-party',
    category: 'Movie & Watch Party',
    title: 'Veto-Free Movie or Watch Pick',
    description:
      'Full pit-wall control over our next movie night, comfort rewatch, or show/race session—picked by you, watched together with zero debate.',
    validityLabel: 'Valid anytime • No expiry',
  },
  {
    id: 'free-pass-wish',
    category: 'Free-Pass Wish (Anything You Want)',
    title: 'Anything-You-Wish Wildcard',
    description:
      'Redeemable for one custom request or wish of your choice—big or small, silly or sweet—pre-approved by Munchkin from the pit wall.',
    validityLabel: 'Valid anytime • No expiry',
  },
  {
    id: 'extra-munchkin-time',
    category: 'Extra Munchkin Time & Attention',
    title: 'Uninterrupted Munchkin Call Pass',
    description:
      'Claim a long, cozy video/voice call, a full rant/venting session, or extra dedicated time with me whenever you need a reset.',
    validityLabel: 'Valid anytime • No expiry',
  },
];
