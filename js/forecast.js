// The daily forecast. {name} is filled with a name from the Lexicon.
// Extra personal lines can be stored in the `records` table under id 'forecast'
// as { lines: [...] } so they stay out of this public repo.
export const FORECAST_LINES = [
  'Clear skies, with a 70% chance of being called {name} before noon.',
  'Warm front moving in from the east. Expect scattered hugs by evening.',
  'Light drizzle of teasing in the afternoon, clearing to full affection by night.',
  'High pressure over the heart. Visibility: excellent. Missing each other: likely.',
  'A gentle breeze of good-morning texts, followed by a long call around midnight.',
  'Barometer reads "{name}". Conditions ideal for terrible jokes.',
  'Sunny intervals. Chance of an unprovoked "I love you": 94%.',
  'Fog of sleepiness in the morning. Lifts after the first voice note.',
  'Heatwave warning: someone will look particularly lovely today.',
  'Scattered showers of photos. Carry an umbrella and a smile.',
  'Tide is high. So is the probability of being called {name} at least twice.',
  'Mild and cosy. Perfect conditions for staying in and staying close.',
  'Gusts of laughter up to 40 knots. Secure all loose dignity.',
  'Overcast with a silver lining named {name}.',
  'Snack-related disagreements possible. Resolution expected within the hour.',
  'Starry night ahead. Recommended activity: not hanging up first.',
  'Pollen count low, cuddle count high.',
  'Unseasonably sweet. Locals report hearing "{name}" on repeat.',
  'Calm seas. A small storm of "where are you?" possible around dinner.',
  'Rainbow likely after an afternoon of overthinking.',
];

// Deterministic "random" per day, so both of you see the same forecast.
export function dayRand(seed) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

const MOODS = ['Tender', 'Giggly', 'Dreamy', 'Clingy', 'Bright', 'Mischievous', 'Cosy', 'Soppy'];

export function forecastFor(dayIso, names, extraLines = []) {
  const r = dayRand(dayIso);
  const lines = [...FORECAST_LINES, ...extraLines];
  const pool = names.length ? names : [{ name: 'love' }];
  const line = lines[Math.floor(r() * lines.length)].replaceAll('{name}', () => pool[Math.floor(r() * pool.length)].name);
  return {
    line,
    temp: 28 + Math.floor(r() * 12),
    mood: MOODS[Math.floor(r() * MOODS.length)],
    hugs: 60 + Math.floor(r() * 41),
  };
}
