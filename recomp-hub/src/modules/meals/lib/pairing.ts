// A tea for each meal, from the Tea module's own suggestion (tea/lib/suggest.ts) at the meal's time:
// green tea before ShiftClock's caffeine cut-off, only caffeine-free teas after it, Plan v7's craving
// teas after dinner and on night shifts. Among the teas that fit that moment, one that goes with the
// dish is put first (Azores green tea with Portuguese food, jasmine with Chinese, mint with North
// African; after the cut-off lemon verbena, ginger with a curry…), and the day's meals get different teas where they can.
// Pure code: the tests check every pairing respects the cut-off.

import { fitsCaffeine, suggest, type Moment, type Why } from '../../tea/lib/suggest.ts';
import { caffeineFree, teaById } from '../../tea/lib/teas.ts';

/** Teas that go with a cuisine or a kind of dish, best first (any of them only when the moment allows it). */
const BY_CUISINE: Record<string, string[]> = {
  portuguese: ['lemonverbena', 'azoresgreen', 'linden', 'chamomile'],
  spanish: ['lemonverbena', 'chamomile', 'rooibos'],
  french: ['linden', 'lemonbalm', 'chamomile'],
  italian: ['lemonbalm', 'chamomile', 'fennel'],
  greek: ['spearmint', 'lemonverbena', 'chamomile'],
  turkish: ['turkish', 'spearmint', 'linden'],
  'north-african': ['moroccanmint', 'spearmint', 'peppermint'],
  'middle-eastern': ['moroccanmint', 'spearmint', 'rosepetal'],
  indian: ['masalachai', 'ginger', 'fennel', 'peppermint'],
  thai: ['lemongrass', 'jasmine', 'ginger'],
  vietnamese: ['lemongrass', 'jasmine', 'ginger'],
  chinese: ['jasmine', 'longjing', 'chrysanthemum'],
  japanese: ['sencha', 'genmaicha', 'mugicha'],
  mexican: ['hibiscus', 'lemongrass'],
  caribbean: ['hibiscus', 'ginger'],
  british: ['englishbreakfast', 'peppermint', 'chamomile'],
  american: ['rooibos', 'peppermint'],
  australian: ['lemonbalm', 'rooibos'],
};
const BY_TAG: Record<string, string[]> = {
  spicy: ['peppermint', 'ginger', 'fennel'],
  curry: ['ginger', 'fennel', 'peppermint'],
  'omega-3': ['lemonverbena', 'lemongrass'],
  breakfast: ['sencha', 'azoresgreen'],
};

export interface Pairing {
  id: string;
  why: Why;
}

/**
 * The tea for a meal at `m.now`. `cuisine` and `tags` describe the dish (null for the plan's plates);
 * `avoid` holds teas already paired with the day's other meals.
 */
export function pairTea(m: Moment, cuisine: string | null, tags: string[] = [], avoid: string[] = []): Pairing {
  const s = suggest(m);
  const fit = (id: string) => !!teaById(id) && fitsCaffeine(s.why, id);
  // after dinner and on night shifts the plan's craving teas lead, as on Today's Tea card; before the
  // cut-off a dish's tea is a caffeinated one (else the plan's green tea), after it a caffeine-free one
  const liked = s.why === 'night' || s.why === 'evening' ? [] : [...(cuisine ? BY_CUISINE[cuisine] ?? [] : []), ...tags.flatMap((t) => BY_TAG[t] ?? [])].filter((id) => fit(id) && (s.why !== 'day' || !caffeineFree(teaById(id)!)));
  const order = [...new Set([...liked, ...s.ids.filter(fit)])];
  const id = order.find((x) => !avoid.includes(x)) ?? order[0] ?? 'nettle';
  return { id, why: s.why };
}
