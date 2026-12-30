import type { CategoryId } from './types';

type TopicId = Exclude<CategoryId, 'top-stories' | 'national' | 'world'>;

/** Upper-case entries match only in upper case, so "US" and "AI" do not match "us" or "said". */
const TOPIC_KEYWORDS: Record<TopicId, string[]> = {
  local: ['chennai', 'tamil nadu', 'coimbatore', 'madurai', 'tiruchi', 'சென்னை', 'தமிழ்நாடு', 'தமிழக'],
  district: ['district collector', 'taluk', 'panchayat', 'village', 'மாவட்ட'],
  markets: ['market', 'stock', 'shares', 'nifty', 'sensex', 'equity', 'IPO', 'BSE', 'NSE', 'bond yield', 'gold price', 'crude oil', 'rupee', 'bitcoin', 'பங்குச்சந்தை', 'தங்கம் விலை'],
  business: ['business', 'startup', 'revenue', 'economy', 'GDP', 'inflation', 'banking', 'corporate', 'earnings', 'tariff', 'RBI'],
  technology: ['technology', 'tech', 'AI', 'artificial intelligence', 'software', 'android', 'iphone', 'cyber', 'cyberattack', 'chipmaker', 'smartphone', 'google', 'openai'],
  science: ['science', 'scientist', 'space', 'satellite', 'climate', 'astronomy', 'NASA', 'ISRO', 'asteroid', 'telescope'],
  'health-medical': ['health', 'medical', 'doctor', 'hospital', 'patient', 'disease', 'vaccine', 'cancer', 'covid', 'virus'],
  politics: ['politics', 'political', 'election', 'parliament', 'lok sabha', 'rajya sabha', 'assembly', 'BJP', 'congress', 'DMK', 'AIADMK', 'TVK', 'senate', 'supreme court', 'தேர்தல்', 'திமுக', 'அதிமுக', 'தவெக', 'பாஜக'],
  sports: ['sports', 'cricket', 'football', 'tennis', 'tournament', 'premier league', 'world cup', 'IPL', 'T20', 'ODI', 'NBA', 'NFL', 'batter', 'bowler', 'striker', 'wicket', 'கிரிக்கெட்'],
  entertainment: ['film', 'movie', 'cinema', 'actor', 'actress', 'music', 'bollywood', 'kollywood', 'OTT', 'netflix', 'box office', 'trailer', 'biopic', 'நடிகர்', 'நடிகை', 'திரைப்பட'],
  lifestyle: ['lifestyle', 'travel', 'recipe', 'fashion', 'wellbeing', 'gardening', 'cooking', 'tourism'],
  'viral-trending': ['viral', 'trending', 'meme', 'social media'],
};

const INDIA_KEYWORDS = ['india', 'indian', 'delhi', 'mumbai', 'bengaluru', 'kerala', 'modi', 'lok sabha', 'BJP'];

const escape = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

interface Matcher {
  anyCase: RegExp | null;
  exactCase: RegExp | null;
}

function toMatcher(keywords: readonly string[]): Matcher {
  const isAcronym = (word: string): boolean => /^[A-Z0-9]+$/.test(word);
  // Whole words only. Indic words take suffixes, so only their start has to match.
  const build = (words: string[], flags: string): RegExp | null =>
    words.length === 0
      ? null
      : new RegExp(
          `(?<![\\p{L}\\p{M}\\p{N}])(?:${words
            .map((word) => (/^[\x20-\x7e]+$/.test(word) ? `${escape(word)}s?(?![\\p{L}\\p{M}\\p{N}])` : escape(word)))
            .join('|')})`,
          flags,
        );
  return {
    anyCase: build(keywords.filter((word) => !isAcronym(word)), 'giu'),
    exactCase: build(keywords.filter(isAcronym), 'gu'),
  };
}

const TOPIC_MATCHERS = (Object.keys(TOPIC_KEYWORDS) as TopicId[]).map((id) => ({
  id,
  matcher: toMatcher(TOPIC_KEYWORDS[id]),
}));
const INDIA_MATCHER = toMatcher(INDIA_KEYWORDS);

const countMatches = (text: string, { anyCase, exactCase }: Matcher): number =>
  (anyCase ? (text.match(anyCase)?.length ?? 0) : 0) + (exactCase ? (text.match(exactCase)?.length ?? 0) : 0);

const TITLE_WEIGHT = 2;
const FEED_BONUS = 2;
const MAX_TEXT_HITS = 2;

const isGeneral = (id: CategoryId): boolean => id === 'top-stories' || id === 'national' || id === 'world';

/** A feed about one topic decides the category. For general feeds, whole-word matches decide. */
export function categorizeStory(title: string, text: string, feedCategories: readonly CategoryId[]): CategoryId {
  const specific = feedCategories.filter((id) => id !== 'top-stories');
  if (specific.length === 1 && specific[0] && !isGeneral(specific[0])) return specific[0];

  let best: CategoryId | null = null;
  let bestScore = 0;
  for (const { id, matcher } of TOPIC_MATCHERS) {
    const inTitle = countMatches(title, matcher) * TITLE_WEIGHT;
    const score = inTitle + Math.min(MAX_TEXT_HITS, countMatches(text, matcher));
    if (score === 0) continue;
    const total = score + (feedCategories.includes(id) ? FEED_BONUS : 0);
    if (total > bestScore) {
      best = id;
      bestScore = total;
    }
  }
  if (best && bestScore >= TITLE_WEIGHT) return best;

  if (specific.includes('national') && specific.includes('world')) {
    return countMatches(`${title} ${text}`, INDIA_MATCHER) > 0 ? 'national' : 'world';
  }
  return specific[0] ?? 'top-stories';
}
