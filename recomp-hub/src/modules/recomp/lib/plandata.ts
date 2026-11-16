// Shift Recomp Plan v7 (LucidField www/apps/recomp-plan.html): the 19 recipes, the 7-day menu and
// the weekly shopping list, as data. English text exactly as in the plan; Portuguese in
// src/i18n/pt-recomp.ts (the tests check every line has its translation).
// Markup inside strings: [r1|text] links to a recipe or section, {text} is a Portuguese product
// name (bold), ^ marks an item that lasts 2–4 weeks.

export interface Macros {
  kcal: number;
  p: number;
  c: number;
  f: number;
  sat: number;
  fib: number;
}
export interface Recipe {
  id: string;
  code: string; // R1 … R16, S1 … S3
  short: string; // name in the recipe index
  name: string;
  ptName: string; // the plan's Portuguese name for the dish
  serves: number;
  time: string;
  desc: string;
  macros: Macros;
  ingredients: string[];
  method: string[];
  note: string;
}
export type Slot = 'Breakfast' | 'Lunch' | 'Snack' | 'Dinner' | 'Late box';
export const SLOTS: Slot[] = ['Breakfast', 'Lunch', 'Snack', 'Dinner', 'Late box'];
export interface Meal {
  slot: Slot;
  name: string;
  desc: string;
  kcal: number;
  p: number;
  c: number;
  f: number;
}
export interface MenuDay {
  id: 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
  day: string;
  theme: string;
  kcal: number;
  p: number;
  fib: number;
  sat: number;
  meals: Meal[];
}
export interface ShopGroup {
  title: string;
  items: string[];
}

/** In the order of the plan's recipe book (R16 sits after R5, as there). */
export const RECIPES: Recipe[] = [
  {
    id: "r1",
    code: "R1",
    short: "Soup-base",
    name: "Lunch-Starter Vegetable Soup",
    ptName: "Sopa-base de legumes (sem batata)",
    serves: 8,
    time: "45 min · batch",
    desc: "Eaten before every lunch · freezes 3 months",
    macros: { kcal: 134, p: 5, c: 18, f: 5, sat: 0.6, fib: 5 },
    ingredients: ["800 g courgette, in chunks", "600 g abóbora (butternut or Portuguese menina), peeled", "400 g cauliflower florets — replaces the potato as thickener", "300 g carrots", "2 medium onions", "1 leek, white and light green part", "3 garlic cloves", "30 ml extra-virgin olive oil (2 tbsp), added at the end", "200 g spinach or 1 bunch couve-galega, shredded", "About 1.5 L water, 2 tsp salt, black pepper"],
    method: ["Put courgette, abóbora, cauliflower, carrots, onion, leek and garlic in a large pot with 1.5 L water and the salt. The water should just cover the vegetables.", "Bring to the boil, then simmer covered for 25 minutes until the carrot is completely soft.", "Blend smooth with a stick blender. Add a little water if it is thicker than single cream.", "Stir in the spinach or couve and simmer 5 more minutes. Turn off the heat, then stir in the olive oil.", "Cool fast (sink of cold water), then portion into 8 containers of about 450 ml. Keep 4 in the fridge (4 days) and freeze 4."],
    note: "This is the tool that fixes lunch overeating. A 450 ml bowl before the main plate fills the stomach for about 130 kcal. The cauliflower gives the creamy texture that potato normally gives, at a third of the calories.",
  },
  {
    id: "r2",
    code: "R2",
    short: "Overnight oats",
    name: "Soy Overnight Oats with Chia & Berries",
    ptName: "Aveia de véspera com chia e frutos vermelhos",
    serves: 1,
    time: "5 min · night before",
    desc: "Breakfast · about 2 g beta-glucan · take-to-work",
    macros: { kcal: 519, p: 22, c: 46, f: 23, sat: 2.9, fib: 17 },
    ingredients: ["60 g rolled oats (flocos de aveia)", "250 ml unsweetened soy drink (bebida de soja sem açúcar)", "15 g chia seeds (1 tbsp)", "100 g frozen mixed berries", "15 g walnuts, chopped", "1 tsp Ceylon cinnamon, pinch of salt, vanilla (optional)"],
    method: ["In a jar, mix oats, chia, cinnamon and salt.", "Pour in the soy drink, stir well, wait 5 minutes and stir again so the chia does not clump.", "Put the frozen berries on top (they thaw overnight and sweeten the oats). Close and refrigerate at least 6 hours.", "Add the walnuts just before eating. Eat cold, or warm for 90 seconds in the microwave."],
    note: "Make 3 jars at once on batch-cook day. They keep 3 days. No honey, no banana: the berries carry the sweetness.",
  },
  {
    id: "r3",
    code: "R3",
    short: "Egg-white porridge",
    name: "Egg-White Protein Porridge with Apple",
    ptName: "Papas de aveia com claras e maçã",
    serves: 1,
    time: "10 min",
    desc: "Breakfast · 30 g protein, no powder needed",
    macros: { kcal: 529, p: 34, c: 57, f: 16, sat: 2.1, fib: 12 },
    ingredients: ["60 g rolled oats", "250 ml unsweetened soy drink", "150 g liquid egg whites (claras pasteurizadas, about 5 whites)", "1 small apple, grated with skin", "10 g walnuts", "1 tsp cinnamon, pinch of salt"],
    method: ["Put oats, soy drink, cinnamon and salt in a small pan on medium heat. Stir until it starts to thicken, about 4 minutes.", "Lower the heat. Pour in the egg whites in a thin stream while whisking fast, so they cook into the porridge instead of scrambling.", "Keep stirring 2–3 minutes until thick and glossy.", "Stir in half the grated apple. Top with the rest of the apple and the walnuts."],
    note: "The whisking in step 2 matters: add the whites slowly and they disappear into a fluffy porridge you cannot taste.",
  },
  {
    id: "r4",
    code: "R4",
    short: "Oven frittata",
    name: "Oven Frittata with Spinach, Pepper & Light Cheese",
    ptName: "Fritada de forno com espinafres, pimento e queijo fresco",
    serves: 6,
    time: "35 min · batch",
    desc: "Breakfast or night-shift box · 6 slices",
    macros: { kcal: 203, p: 20, c: 5, f: 11, sat: 3.5, fib: 2 },
    ingredients: ["8 large eggs", "300 g liquid egg whites", "200 g baby spinach", "1 red and ½ green pepper, diced", "1 onion, diced", "150 g queijo fresco light, crumbled", "10 ml olive oil for the pan", "Oregano, black pepper, ½ tsp salt"],
    method: ["Heat the oven to 180 °C. Line a 20 × 30 cm tray with baking paper.", "Soften onion and peppers in the olive oil for 6 minutes. Add the spinach and stir until it wilts. Spread in the tray.", "Whisk eggs, egg whites, salt, pepper and oregano. Pour over the vegetables. Scatter the queijo fresco on top.", "Bake 22–25 minutes until the centre no longer wobbles. Cool 10 minutes and cut into 6 slices.", "Keeps 4 days in the fridge. Eat cold on night shifts or warm for 40 seconds."],
    note: "Mixing whole eggs with whites keeps the protein high and the yolk count to about 1.3 per slice.",
  },
  {
    id: "r5",
    code: "R5",
    short: "Chickpea tuna box",
    name: "Chickpea, Tuna & Egg Lunch Box",
    ptName: "Salada de grão com atum e ovo",
    serves: 1,
    time: "10 min",
    desc: "Lunch box · no cooking if eggs are pre-boiled",
    macros: { kcal: 568, p: 52, c: 37, f: 21, sat: 4.1, fib: 13 },
    ingredients: ["150 g cooked chickpeas (grão), drained and rinsed", "120 g tuna in water, drained (about 1½ cans)", "1 hard-boiled egg, quartered", "150 g cherry tomatoes, halved", "½ cucumber, diced", "¼ red pepper, diced", "¼ red onion, sliced thin", "10 ml olive oil", "Lemon juice, parsley, oregano, salt, pepper"],
    method: ["Rinse the chickpeas well under the tap (removes salt and the can liquid).", "Put everything except the egg in a box. Dress with olive oil, lemon, oregano, salt and pepper.", "Place the egg on top. Close and keep cold until lunch. It holds 24 hours."],
    note: "Pack the dressing in a small pot on shift days so the salad stays crisp.",
  },
  {
    id: "r16",
    code: "R16",
    short: "Feijão-frade & mackerel",
    name: "Black-Eyed Bean Salad with Mackerel",
    ptName: "Salada de feijão-frade com cavala",
    serves: 1,
    time: "10 min",
    desc: "Lunch box · oily fish from a can",
    macros: { kcal: 535, p: 36, c: 42, f: 21, sat: 3.6, fib: 17 },
    ingredients: ["200 g cooked black-eyed beans (feijão-frade), rinsed", "1 can mackerel in olive oil, drained (about 90 g)", "1 tomato, diced", "½ green pepper, diced", "¼ onion, chopped fine", "5 ml olive oil", "Parsley, 1 tbsp vinegar, salt, pepper"],
    method: ["Rinse the beans. Mix with tomato, pepper, onion and parsley.", "Dress with vinegar, olive oil, salt and pepper.", "Flake the mackerel on top. Keeps 24 hours in the fridge."],
    note: "Feijão-frade com atum is a classic; swapping the tuna for mackerel adds about 1.5 g of omega-3.",
  },
  {
    id: "r6",
    code: "R6",
    short: "Bacalhau com grão",
    name: "Salt Cod with Chickpeas, Spinach & Egg",
    ptName: "Bacalhau com grão, espinafres e ovo",
    serves: 2,
    time: "30 min (+ 24–48 h soaking)",
    desc: "Lunch or dinner · classic, lighter",
    macros: { kcal: 644, p: 67, c: 32, f: 24, sat: 4.4, fib: 14 },
    ingredients: ["450 g soaked salt cod (bacalhau demolhado), thick loin", "300 g cooked chickpeas", "300 g spinach", "2 eggs, hard-boiled", "1 onion, in half-moons", "2 garlic cloves, sliced", "25 ml extra-virgin olive oil (a little less than 2 tbsp)", "Parsley, vinegar, black pepper"],
    method: ["Put the cod in a pan of cold water, bring to a simmer and poach 8–10 minutes until it flakes. Lift it out and keep 2 ladles of the water.", "Warm the chickpeas in the cod water for 5 minutes, then drain.", "In a frying pan, cook onion and garlic in half the olive oil for 5 minutes. Add the spinach and stir until wilted.", "Plate the chickpeas and spinach, flake the cod on top, add the halved eggs.", "Finish with the rest of the olive oil, a splash of vinegar, parsley and pepper."],
    note: "Buy pre-soaked frozen bacalhau (demolhado ultracongelado) to skip the 2-day soak.",
  },
  {
    id: "r7",
    code: "R7",
    short: "Turkey curry",
    name: "Turkey Curry with Chickpeas & Red Lentils",
    ptName: "Caril de peru com grão e lentilhas",
    serves: 4,
    time: "40 min · batch",
    desc: "Lunch · freezes well · serve with 50 g (raw) brown rice",
    macros: { kcal: 516, p: 59, c: 38, f: 11, sat: 3.2, fib: 11 },
    ingredients: ["700 g turkey breast, in 2 cm cubes", "120 g dry red lentils, rinsed", "300 g cooked chickpeas", "400 g tomato passata (polpa de tomate)", "2 onions, diced", "200 g spinach", "3 garlic cloves + 3 cm fresh ginger, grated", "100 ml light coconut milk", "20 ml olive oil", "2 tbsp mild curry powder, 1 tsp turmeric, 1 tsp cumin, 600 ml water, salt, lemon"],
    method: ["Brown the turkey in half the oil in batches, 3 minutes per batch. Set aside.", "Add the rest of the oil, onion, garlic and ginger. Cook 6 minutes until soft. Add the spices and stir 1 minute.", "Add passata, lentils and 600 ml water. Simmer 15 minutes, stirring now and then, until the lentils break down.", "Return the turkey with the chickpeas. Simmer 8 minutes. Stir in the spinach and coconut milk. Heat through, add lemon and salt.", "Portion into 4 boxes. Cook the brown rice separately (see batch-cook), cool it, and add 150 g cooked rice per box."],
    note: "Light coconut milk gives the curry its body; 100 ml over 4 portions keeps saturated fat at about 2 g per serving.",
  },
  {
    id: "r8",
    code: "R8",
    short: "Turkey chilli",
    name: "Turkey & Bean Chilli",
    ptName: "Chili de peru e feijão",
    serves: 4,
    time: "40 min · batch",
    desc: "Lunch · freezes well · serve with 50 g (raw) brown rice",
    macros: { kcal: 472, p: 52, c: 34, f: 11, sat: 2.4, fib: 13 },
    ingredients: ["700 g lean turkey mince (peito de peru picado)", "500 g cooked red or black beans (2 jars, drained)", "500 g tomato passata", "2 peppers, diced", "2 onions, diced", "3 garlic cloves", "20 ml olive oil", "2 tsp cumin, 2 tsp smoked paprika (pimentão fumado), 1 tsp oregano, chilli to taste, 1 tsp cocoa (optional), salt"],
    method: ["Cook onion and peppers in the oil 8 minutes. Add garlic and spices, stir 1 minute.", "Add the turkey mince. Break it up and cook until no longer pink, 6 minutes.", "Add passata, beans and 150 ml water. Simmer uncovered 20 minutes until thick.", "Taste for salt and chilli. Portion into 4 boxes with 150 g cooked brown rice each."],
    note: "Cocoa sounds strange but deepens the flavour the way the fat in beef mince usually does.",
  },
  {
    id: "r9",
    code: "R9",
    short: "Oven sardines",
    name: "Oven Sardines with Crushed Potatoes",
    ptName: "Sardinhas no forno com batata a murro",
    serves: 2,
    time: "45 min",
    desc: "Dinner · oily fish · best June–October",
    macros: { kcal: 665, p: 47, c: 47, f: 31, sat: 7, fib: 9 },
    ingredients: ["10–12 medium fresh sardines (about 700 g whole = 400 g edible), gutted, scales rubbed off", "450 g small potatoes, skin on", "1 red pepper, for roasting", "Lettuce or rocket (150 g)", "2 tomatoes", "½ onion, sliced thin", "20 ml olive oil", "Coarse salt, garlic, vinegar, oregano"],
    method: ["Heat the oven to 220 °C. Boil the potatoes in salted water 15 minutes. Drain.", "Put potatoes and the whole pepper on a tray. Press each potato with a fist or a glass until it cracks (a murro). Brush with half the olive oil, add crushed garlic. Roast 25 minutes.", "Salt the sardines with coarse salt 10 minutes before cooking. Lay them on a rack or baking paper and bake the last 12–14 minutes (or grill them, 4 minutes a side).", "Peel and slice the roasted pepper. Make the salad with tomato, onion, the rest of the oil, vinegar and oregano."],
    note: "Out of season, use 2 cans of sardines in olive oil (drained) per person with the same sides. Same omega-3, 10-minute dinner.",
  },
  {
    id: "r10",
    code: "R10",
    short: "Mackerel, salsa verde",
    name: "Grilled Mackerel with Salsa Verde",
    ptName: "Cavala grelhada com molho verde",
    serves: 2,
    time: "30 min",
    desc: "Dinner · oily fish",
    macros: { kcal: 699, p: 56, c: 42, f: 32, sat: 7.1, fib: 11 },
    ingredients: ["2 medium cavalas, filleted (about 450 g fillet)", "1 large head broccoli", "400 g potatoes, boiled in chunks", "15 ml olive oil for the salsa verde", "Salsa verde: big handful parsley + coriander, 1 garlic clove, zest and juice of ½ lemon, 1 tsp vinegar, salt"],
    method: ["Boil the potatoes 15 minutes. Steam the broccoli over them for the last 5 minutes.", "Chop the herbs and garlic very fine (or blitz). Mix with lemon, vinegar, olive oil and salt.", "Score the mackerel skin 3 times. Season. Cook skin-down in a very hot non-stick pan (no oil) for 4 minutes, turn and cook 1 more minute.", "Plate fish, potatoes and broccoli. Spoon salsa verde over everything."],
    note: "Mackerel has its own fat. The hot dry pan crisps the skin without adding oil.",
  },
  {
    id: "r11",
    code: "R11",
    short: "Walnut salmon",
    name: "Walnut-Crusted Salmon with Green Beans",
    ptName: "Salmão com crosta de nozes e ervas",
    serves: 2,
    time: "25 min",
    desc: "Dinner · oily fish",
    macros: { kcal: 639, p: 44, c: 33, f: 34, sat: 6.5, fib: 10 },
    ingredients: ["2 salmon fillets, 180 g each", "20 g walnuts, chopped fine", "400 g green beans", "300 g new potatoes", "5 ml olive oil", "1 tsp Dijon mustard, dill or parsley, lemon, salt, pepper"],
    method: ["Heat the oven to 200 °C. Boil the potatoes 15 minutes; steam the beans on top for the last 6.", "Place salmon on baking paper. Brush the top with mustard.", "Mix walnuts, herbs, lemon zest and a pinch of salt. Press onto the mustard.", "Bake 12–14 minutes. Toss beans and potatoes with the olive oil and lemon juice."],
    note: "Salmon is the richest omega-3 fish on this plan (close to 4 g EPA+DHA in one 180 g fillet).",
  },
  {
    id: "r12",
    code: "R12",
    short: "Roast chicken tray",
    name: "Lemon-Garlic Roast Chicken Tray",
    ptName: "Frango assado com limão, alho e legumes",
    serves: 4,
    time: "55 min · batch",
    desc: "Dinner or lunch · tray bake",
    macros: { kcal: 577, p: 53, c: 48, f: 19, sat: 3.8, fib: 9 },
    ingredients: ["900 g skinless, boneless chicken thighs", "800 g potatoes, in wedges", "2 peppers, in strips", "2 red onions, in wedges", "2 courgettes, in half-moons", "1 head garlic, cloves smashed", "30 ml olive oil", "1 lemon (zest + juice), 1 tsp paprika, rosemary, thyme, bay leaf, salt"],
    method: ["Heat the oven to 210 °C. Marinate the chicken in lemon, paprika, garlic, herbs and salt for 15 minutes (or overnight).", "Toss potatoes with half the oil and salt. Roast 20 minutes on the biggest tray.", "Add chicken, peppers, onion and courgette. Drizzle with the rest of the oil.", "Roast 25–30 minutes, turning once, until the chicken reaches 75 °C in the middle and the potatoes are golden.", "Portion into 4. Eat 2 hot and box 2 for lunches."],
    note: "Skinless thighs stay juicy and have a third of the saturated fat of skin-on.",
  },
  {
    id: "r13",
    code: "R13",
    short: "Carapaus & bean rice",
    name: "Roast Horse Mackerel with Brown Bean Rice",
    ptName: "Carapaus assados com arroz de feijão integral",
    serves: 2,
    time: "50 min",
    desc: "Dinner · very Portuguese, lighter",
    macros: { kcal: 720, p: 65, c: 69, f: 17, sat: 3.1, fib: 12 },
    ingredients: ["6–8 medium carapaus (about 800 g whole = 500 g edible)", "120 g brown rice (raw)", "200 g cooked red beans (feijão encarnado)", "2 ripe tomatoes, grated", "1 onion, diced", "2 garlic cloves", "20 ml olive oil", "Salad leaves", "Bay leaf, coriander, coarse salt, lemon"],
    method: ["Cook onion and garlic in the olive oil 5 minutes. Add grated tomato and bay leaf, cook 5 minutes.", "Add the brown rice and 450 ml water with salt. Cover and simmer 35 minutes.", "Stir in the beans and a splash of water; cook 5 more minutes so it stays soupy (malandrinho). Finish with coriander.", "Meanwhile salt the carapaus and bake at 220 °C for 15–18 minutes, or grill.", "Serve with salad and lemon."],
    note: "Carapau is lean (about 2 g fat per 100 g), so it is a protein meal, not an omega-3 meal. That is why it is paired with the week's other oily fish.",
  },
  {
    id: "r14",
    code: "R14",
    short: "Octopus lagareiro",
    name: "Light Octopus Lagareiro",
    ptName: "Polvo à lagareiro leve",
    serves: 2,
    time: "60 min (octopus pre-frozen)",
    desc: "Weekend lunch",
    macros: { kcal: 736, p: 71, c: 60, f: 20, sat: 3.3, fib: 11 },
    ingredients: ["1 kg frozen octopus (gives about 400 g cooked)", "500 g small potatoes", "400 g grelos or broccoli", "4 garlic cloves, sliced", "30 ml olive oil (not the usual 150 ml)", "1 onion (for the cooking water), bay leaf, coriander, coarse salt"],
    method: ["Thaw the octopus overnight in the fridge. Simmer it with the onion and bay leaf (no salt) for 40–50 minutes until a fork slides into the thickest part.", "Boil the potatoes in skins 15 minutes, then crush lightly (a murro) and roast at 220 °C for 15 minutes.", "Cut the octopus into legs. Roast 10 minutes on the same tray.", "Warm the olive oil with the garlic until the garlic just colours. Pour over octopus and potatoes. Serve with boiled grelos."],
    note: "The traditional recipe floods the dish in olive oil. Warm garlic oil poured at the end gives the same flavour with a fifth of the oil.",
  },
  {
    id: "r15",
    code: "R15",
    short: "Turkey burgers",
    name: "Turkey & Oat Burgers",
    ptName: "Hambúrgueres de peru com aveia",
    serves: 4,
    time: "30 min · batch",
    desc: "Dinner · 8 burgers, 2 per serving · freeze raw",
    macros: { kcal: 399, p: 56, c: 13, f: 13, sat: 3.5, fib: 2 },
    ingredients: ["900 g lean turkey mince", "60 g oats, blitzed", "2 eggs", "1 onion, grated", "2 garlic cloves, grated", "10 ml olive oil for the pan", "Parsley, 1 tsp smoked paprika, 1 tsp salt, pepper"],
    method: ["Mix everything except the oil. Wet your hands and form 8 burgers of about 150 g.", "Chill 15 minutes so they hold together.", "Cook in a lightly oiled non-stick pan, 5 minutes a side on medium heat, until 75 °C inside.", "Freeze extra burgers raw between baking paper; cook from frozen, 8 minutes a side."],
    note: "Serve 2 burgers without a bun, with a big salad and roasted sweet potato wedges.",
  },
  {
    id: "s1",
    code: "S1",
    short: "Hummus",
    name: "Homemade Hummus",
    ptName: "Húmus caseiro",
    serves: 8,
    time: "10 min",
    desc: "Snack · 60 g portions",
    macros: { kcal: 134, p: 6, c: 11, f: 7, sat: 0.9, fib: 5 },
    ingredients: ["480 g cooked chickpeas (keep some of the liquid)", "40 g tahini", "Juice of 1½ lemons", "2 garlic cloves", "20 ml olive oil", "½ tsp cumin, salt, 60–80 ml cold water or chickpea liquid"],
    method: ["Blend chickpeas, tahini, lemon, garlic, cumin and salt for 1 minute.", "With the motor running, add the cold water a little at a time until very smooth.", "Blend in the olive oil. Divide into 8 small pots of about 60 g. Keeps 5 days."],
    note: "Eat with carrot, pepper, cucumber and celery sticks rather than bread.",
  },
  {
    id: "s2",
    code: "S2",
    short: "Crispy chickpeas",
    name: "Crispy Spiced Chickpeas",
    ptName: "Grão torrado com especiarias",
    serves: 4,
    time: "40 min",
    desc: "Snack · crunchy, replaces crisps",
    macros: { kcal: 152, p: 8, c: 16, f: 5, sat: 0.6, fib: 6 },
    ingredients: ["400 g cooked chickpeas, drained and dried well", "10 ml olive oil", "1 tsp smoked paprika, ½ tsp cumin, ½ tsp garlic powder, salt"],
    method: ["Heat the oven to 200 °C. Dry the chickpeas completely with a tea towel.", "Toss with oil and spices. Spread on a tray in one layer.", "Roast 30–35 minutes, shaking twice, until crunchy. Cool on the tray. Keeps 3 days in an open jar."],
    note: "A 100 g portion replaces a bag of crisps with 8 g protein and 6 g fibre.",
  },
  {
    id: "s3",
    code: "S3",
    short: "Chia pudding",
    name: "Chia Pudding with Walnuts",
    ptName: "Pudim de chia com nozes",
    serves: 2,
    time: "5 min · overnight",
    desc: "Snack or breakfast add-on (from your v6)",
    macros: { kcal: 290, p: 12, c: 9, f: 20, sat: 2.1, fib: 13 },
    ingredients: ["300 ml unsweetened soy drink", "45 g chia seeds", "160 g berries", "30 g walnuts", "1 tsp cinnamon, 1 tsp vanilla, pinch of salt"],
    method: ["Whisk soy drink, cinnamon, vanilla and salt. Add the chia and whisk again.", "Rest 5 minutes, stir, then refrigerate 2 hours or overnight.", "Top with berries and walnuts just before eating."],
    note: "Keeps 4 days.",
  },
];

export const MENU: MenuDay[] = [
  {
    id: "mon",
    day: "Monday",
    theme: "Sardine day",
    kcal: 2520,
    p: 190,
    fib: 60,
    sat: 18,
    meals: [
      { slot: "Breakfast", name: "[r2|Soy Overnight Oats with Chia & Berries]", desc: "Egg-white omelette (150 g whites) with herbs", kcal: 600, p: 38, c: 48, f: 24 },
      { slot: "Lunch", name: "[r5|Chickpea, Tuna & Egg Lunch Box]", desc: "[r1|Soup-base first] (450 ml) · 1 orange", kcal: 790, p: 58, c: 71, f: 26 },
      { slot: "Snack", name: "150 g cottage cheese", desc: "1 apple", kcal: 210, p: 18, c: 22, f: 5 },
      { slot: "Dinner", name: "[r9|Oven Sardines with Crushed Potatoes]", desc: "", kcal: 660, p: 47, c: 47, f: 31 },
      { slot: "Late box", name: "[s1|Homemade Hummus] (40 g)", desc: "100 g cold roast chicken breast · Carrot sticks", kcal: 260, p: 28, c: 19, f: 6 },
    ],
  },
  {
    id: "tue",
    day: "Tuesday",
    theme: "Bacalhau day",
    kcal: 2520,
    p: 213,
    fib: 53,
    sat: 19,
    meals: [
      { slot: "Breakfast", name: "[r4|Oven Frittata with Spinach, Pepper & Light Cheese] (2 slices)", desc: "1 slice rye bread (50 g) · 2 kiwis", kcal: 620, p: 46, c: 49, f: 23 },
      { slot: "Lunch", name: "[r6|Salt Cod with Chickpeas, Spinach & Egg]", desc: "[r1|Soup-base first] (450 ml)", kcal: 780, p: 72, c: 50, f: 29 },
      { slot: "Snack", name: "200 g plain unsweetened soy yogurt", desc: "100 g berries · 15 g pumpkin seeds · 1 apple", kcal: 300, p: 14, c: 30, f: 13 },
      { slot: "Dinner", name: "[r12|Lemon-Garlic Roast Chicken Tray]", desc: "", kcal: 580, p: 53, c: 48, f: 19 },
      { slot: "Late box", name: "100 g roast turkey breast", desc: "Cucumber sticks · 20 g almonds", kcal: 240, p: 29, c: 6, f: 11 },
    ],
  },
  {
    id: "wed",
    day: "Wednesday",
    theme: "Mackerel day",
    kcal: 2470,
    p: 180,
    fib: 55,
    sat: 17,
    meals: [
      { slot: "Breakfast", name: "[r3|Egg-White Protein Porridge with Apple]", desc: "", kcal: 530, p: 34, c: 57, f: 16 },
      { slot: "Lunch", name: "[r7|Turkey Curry with Chickpeas & Red Lentils]", desc: "[r1|Soup-base first] (450 ml) · 150 g cooked brown rice (50 g raw)", kcal: 830, p: 67, c: 93, f: 17 },
      { slot: "Snack", name: "[s1|Homemade Hummus]", desc: "Carrot and pepper sticks · 1 orange", kcal: 280, p: 8, c: 39, f: 7 },
      { slot: "Dinner", name: "[r10|Grilled Mackerel with Salsa Verde]", desc: "", kcal: 700, p: 56, c: 42, f: 32 },
      { slot: "Late box", name: "100 g queijo fresco light", desc: "Tomato with oregano", kcal: 130, p: 13, c: 8, f: 5 },
    ],
  },
  {
    id: "thu",
    day: "Thursday",
    theme: "Salmon day",
    kcal: 2490,
    p: 176,
    fib: 57,
    sat: 19,
    meals: [
      { slot: "Breakfast", name: "3 eggs + 100 g egg whites, scrambled", desc: "100 g spinach · 1 tomato · 1 tsp olive oil · 60 g rye bread · 1 pear", kcal: 640, p: 43, c: 53, f: 24 },
      { slot: "Lunch", name: "[r8|Turkey & Bean Chilli]", desc: "[r1|Soup-base first] (450 ml) · 150 g cooked brown rice (50 g raw)", kcal: 790, p: 60, c: 88, f: 17 },
      { slot: "Snack", name: "200 g soy yogurt", desc: "100 g berries · 15 g walnuts", kcal: 240, p: 11, c: 12, f: 15 },
      { slot: "Dinner", name: "[r11|Walnut-Crusted Salmon with Green Beans]", desc: "", kcal: 640, p: 44, c: 33, f: 34 },
      { slot: "Late box", name: "150 g edamame, steamed, sea salt", desc: "", kcal: 180, p: 18, c: 8, f: 8 },
    ],
  },
  {
    id: "fri",
    day: "Friday",
    theme: "Carapau day",
    kcal: 2530,
    p: 195,
    fib: 64,
    sat: 15,
    meals: [
      { slot: "Breakfast", name: "[r2|Soy Overnight Oats with Chia & Berries]", desc: "Egg-white omelette (150 g whites) with spinach", kcal: 600, p: 38, c: 48, f: 24 },
      { slot: "Lunch", name: "[r16|Black-Eyed Bean Salad with Mackerel]", desc: "[r1|Soup-base first] (450 ml) · 1 apple", kcal: 750, p: 42, c: 77, f: 26 },
      { slot: "Snack", name: "150 g cottage cheese", desc: "2 kiwis · 15 g pumpkin seeds", kcal: 300, p: 23, c: 23, f: 13 },
      { slot: "Dinner", name: "[r13|Roast Horse Mackerel with Brown Bean Rice]", desc: "", kcal: 720, p: 65, c: 69, f: 17 },
      { slot: "Late box", name: "100 g roast turkey breast", desc: "Pepper strips · Cucumber", kcal: 160, p: 26, c: 10, f: 2 },
    ],
  },
  {
    id: "sat",
    day: "Saturday",
    theme: "Octopus lunch",
    kcal: 2520,
    p: 209,
    fib: 47,
    sat: 20,
    meals: [
      { slot: "Breakfast", name: "[r4|Oven Frittata with Spinach, Pepper & Light Cheese] (2 slices)", desc: "1 slice rye bread · 1 orange", kcal: 610, p: 46, c: 47, f: 23 },
      { slot: "Lunch", name: "[r14|Light Octopus Lagareiro]", desc: "[r1|Soup-base first] (450 ml)", kcal: 870, p: 76, c: 77, f: 25 },
      { slot: "Snack", name: "200 g soy yogurt", desc: "100 g berries · 20 g almonds", kcal: 260, p: 13, c: 13, f: 15 },
      { slot: "Dinner", name: "[r15|Turkey & Oat Burgers]", desc: "Big green salad · Tomato · 150 g sweet potato wedges · 10 ml olive oil", kcal: 670, p: 62, c: 46, f: 24 },
      { slot: "Late box", name: "100 g queijo fresco light", desc: "Cucumber", kcal: 120, p: 13, c: 6, f: 5 },
    ],
  },
  {
    id: "sun",
    day: "Sunday",
    theme: "Batch-cook day",
    kcal: 2460,
    p: 179,
    fib: 54,
    sat: 17,
    meals: [
      { slot: "Breakfast", name: "[r3|Egg-White Protein Porridge with Apple]", desc: "100 g berries · 15 g almonds", kcal: 660, p: 39, c: 66, f: 24 },
      { slot: "Lunch", name: "[r12|Lemon-Garlic Roast Chicken Tray]", desc: "[r1|Soup-base first] (450 ml)", kcal: 710, p: 57, c: 65, f: 23 },
      { slot: "Snack", name: "[s1|Homemade Hummus]", desc: "Pepper and carrot sticks · 1 apple · 15 g walnuts", kcal: 350, p: 10, c: 37, f: 17 },
      { slot: "Dinner", name: "3-egg omelette", desc: "150 g mushrooms · Spinach · 50 g queijo fresco light · 1 tsp olive oil · Green salad · 200 g boiled potato, sliced into the omelette", kcal: 590, p: 42, c: 40, f: 26 },
      { slot: "Late box", name: "1½ cans tuna in water", desc: "Cucumber and cherry tomatoes", kcal: 150, p: 31, c: 4, f: 1 },
    ],
  },
];

/** The shopping list in the plan's order: the tick for item n is key "n" in recomp7-shop (counted across groups). */
export const SHOP: ShopGroup[] = [
  {
    title: "Peixe e marisco · Fish",
    items: [
      "{Sardinhas frescas} 700 g whole (≈10 medium). Out of season: 4 cans in olive oil",
      "{Cavala} 2 medium, filleted at the counter (≈450 g fillet)",
      "{Salmão} 2 fillets, 180 g each",
      "{Bacalhau demolhado ultracongelado} 450 g loin",
      "{Carapau} 800 g (6–8 medium)",
      "{Polvo congelado} 1 kg",
      "{Atum ao natural} 4 cans",
      "{Cavala em azeite} 2 cans · {sardinhas em lata} 2 cans (rescue)",
    ],
  },
  {
    title: "Aves e ovos · Poultry & eggs",
    items: [
      "{Perna de frango desossada, sem pele} 900 g",
      "{Peito de frango} 250 g (night boxes)",
      "{Peito de peru} 700 g cubed (curry) + 250 g sliced/roasted (boxes)",
      "{Peito de peru picado} 700 g (chilli). Burgers: +900 g every other week",
      "{Ovos} 2 dozen (L)",
      "{Claras pasteurizadas} 2 × 500 g",
    ],
  },
  {
    title: "Queijos leves e soja · Light cheese & soy",
    items: [
      "{Queijo cottage} 2 × 200 g",
      "{Queijo fresco light / magro} 2 × 250 g",
      "{Bebida de soja sem açúcar} 2 L (calcium-enriched)",
      "{Iogurte de soja natural sem açúcar} 750 g",
      "{Edamame congelado} 500 g",
    ],
  },
  {
    title: "Leguminosas e hidratos · Legumes & starch",
    items: [
      "{Grão-de-bico cozido} 4 jars (≈1.4 kg drained)",
      "{Feijão encarnado ou preto} 3 jars",
      "{Feijão-frade cozido} 1 jar",
      "{Lentilhas vermelhas} 500 g ^",
      "{Batata} 3 kg (small and medium)",
      "{Batata-doce} 500 g",
      "{Flocos de aveia} 1 kg ^",
      "{Arroz integral} 1 kg ^",
      "{Pão de centeio} 1 small loaf, sliced and frozen",
    ],
  },
  {
    title: "Legumes e verduras · Vegetables",
    items: [
      "{Courgette} 5 (≈1.3 kg)",
      "{Abóbora} 700 g · {couve-flor} 1 head",
      "{Cenoura} 1.5 kg · {alho-francês} 1",
      "{Cebola} 2 kg · {cebola roxa} 2 · {alho} 2 heads",
      "{Espinafres} 2 × 300 g fresh + 1 kg frozen",
      "{Pimentos} 7 (red, green, yellow)",
      "{Tomate} 1.2 kg + {tomate-cereja} 500 g",
      "{Pepino} 4 · {alface / rúcula} 3 bags",
      "{Brócolos} 2 heads · {grelos} 1 bunch · {feijão-verde} 400 g",
      "{Cogumelos} 250 g",
      "{Salsa, coentros} 1 bunch each · {limões} 5 · {gengibre} 1 piece",
    ],
  },
  {
    title: "Fruta · Fruit",
    items: [
      "{Maçãs} 6",
      "{Laranjas} 4",
      "{Kiwis} 4 · {pera} 1",
      "{Frutos vermelhos congelados} 1 kg",
    ],
  },
  {
    title: "Frutos secos e sementes · Nuts & seeds",
    items: [
      "{Nozes} 200 g · {amêndoas} 150 g (unsalted)",
      "{Sementes de abóbora} 100 g",
      "{Sementes de chia} 250 g ^",
      "{Tahini} 1 jar ^",
      "{Farelo de aveia} 500 g (oat bran) ^",
    ],
  },
  {
    title: "Despensa · Pantry",
    items: [
      "{Azeite virgem extra} 1 L ^",
      "{Polpa de tomate} 1 kg · {leite de coco light} 200 ml",
      "{Spices}: caril, cúrcuma, cominhos, pimentão-doce fumado, orégãos, canela do Ceilão, louro, piri-piri",
      "{Mostarda Dijon}, vinagre de vinho, sal grosso, cacau puro",
      "{Chocolate 85%} 1 bar",
    ],
  },
  {
    title: "Bebidas e suplementos · Drinks & supplements",
    items: [
      "{Chá verde}, hibisco, canela, urtiga ^",
      "{Café} (espresso or ground)",
      "{Óleo de peixe} concentrate, high EPA+DHA per capsule",
      "{Psyllium} husk powder",
      "{Creatina monohidratada} (optional)",
    ],
  },
];

export const SHOP_COUNT = SHOP.reduce((n, g) => n + g.items.length, 0);

export function recipeById(id: string): Recipe | undefined {
  return RECIPES.find((r) => r.id === id);
}
