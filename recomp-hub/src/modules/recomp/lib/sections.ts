// The sections of Shift Recomp Plan v7, in the plan's order, with the plan's own titles. The text
// of each section is in content/en/<id>.html (copied from recomp-plan.html) and content/pt/<id>.html.
// Interactive parts sit where the page had them, as <div data-slot="…"></div>:
// calc (Energy), menu (7-day menu), recipes (Recipe book), shop (Shopping list).

export interface Section {
  id: string;
  num: string; // "00 · Priority"
  group: 'Overview' | 'Priority' | 'Nutrition' | 'Training' | 'Plan';
  nav: string; // name in the plan's side menu
  title: string; // the section's heading
}

export const SECTIONS: Section[] = [
  { id: 'intro', num: 'v7', group: 'Overview', nav: 'Profile & Targets', title: 'Shift Recomp Plan v7' },
  { id: 'lipids', num: '00 · Priority', group: 'Priority', nav: 'Triglyceride Food Levers', title: 'Triglyceride & Cholesterol Food Levers' },
  { id: 'energy', num: '01 · Energy & Macros', group: 'Nutrition', nav: 'Energy & Macros', title: '2,500 kcal a Day, Adjusted by the Scale' },
  { id: 'shifts', num: '02 · Shift Eating System', group: 'Nutrition', nav: 'Shift Eating System', title: 'Same Five Meals, Different Clock' },
  { id: 'protocols', num: '03 · Protocols', group: 'Nutrition', nav: 'Lunch & Craving Protocols', title: 'Lunch & Craving Protocols' },
  { id: 'mealplan', num: '04 · 7-Day Menu', group: 'Nutrition', nav: '7-Day Menu', title: 'One Week of Eating, Every Number Calculated' },
  { id: 'recipes', num: '05 · Recipe Book', group: 'Nutrition', nav: 'Recipe Book', title: 'Nineteen Recipes, Portuguese Kitchen, Low Sugar' },
  { id: 'pantry', num: '06 · Shopping', group: 'Nutrition', nav: 'Shopping List', title: 'Weekly Shopping List' },
  { id: 'supps', num: '07 · Supplements & Teas', group: 'Nutrition', nav: 'Supplements & Teas', title: 'Only What Has Evidence' },
  { id: 'week', num: '08 · Training Week', group: 'Training', nav: 'Training Week', title: 'Keep the Walks, Add the Weights' },
  { id: 'walking', num: '09 · Walking', group: 'Training', nav: 'Walking', title: 'Zone 2 Base, One Hill Session' },
  { id: 'strength', num: '10 · Strength Program', group: 'Training', nav: '12-Week Strength Program', title: '12 Weeks: Groove, Build, Push' },
  { id: 'equipment', num: '11 · Workouts by Equipment', group: 'Training', nav: 'Workouts by Equipment', title: 'One Session for Each Piece of Kit' },
  { id: 'library', num: '12 · Exercise Library', group: 'Training', nav: 'Exercise Library', title: 'Technique Cues, by Equipment' },
  { id: 'jumprope', num: '13 · Jump Rope & Achilles', group: 'Training', nav: 'Jump Rope & Achilles', title: 'Build the Tendon Before the Engine' },
  { id: 'calendar', num: '14 · 12-Week Calendar', group: 'Plan', nav: '12-Week Calendar', title: 'Week by Week, Block 1' },
  { id: 'phases', num: '15 · 12-Month Phases', group: 'Plan', nav: '12-Month Phases', title: 'Three Blocks to 92 kg, Then Hold It' },
  { id: 'tracking', num: '16 · Tracking', group: 'Plan', nav: 'Tracking', title: 'What to Measure, and When to Act' },
  { id: 'sources', num: '17 · Sources', group: 'Plan', nav: 'Sources', title: 'Where the Numbers Come From' },
];
export const GROUPS = ['Overview', 'Priority', 'Nutrition', 'Training', 'Plan'] as const;

export function sectionById(id: string): Section | undefined {
  return SECTIONS.find((s) => s.id === id);
}

/** Which section an in-page link of the plan (#r1, #supps, #sessA, #w-kb, #lib-trx…) belongs to. */
export function sectionOfAnchor(anchor: string): string | null {
  const a = anchor.replace(/^#/, '');
  if (sectionById(a)) return a;
  if (a === 'hero') return 'intro';
  if (/^(r\d+|s\d+)$/.test(a)) return 'recipes';
  if (/^menu-/.test(a)) return 'mealplan';
  if (/^(sess[ABC]|warmup)$/.test(a)) return 'strength';
  if (/^w-/.test(a)) return 'equipment';
  if (/^lib-/.test(a)) return 'library';
  if (a === 'calc') return 'energy';
  return null;
}

/** Splits a section's HTML at its slots: [html, slot, html, slot, html…]. */
export function splitSlots(html: string): string[] {
  return html.split(/<div data-slot="(\w+)"><\/div>/);
}
