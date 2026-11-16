// Mince and sausage dishes from TheMealDB with the food rules' turkey swaps (Phase 4b): red-meat
// mince → turkey mince, sausages → turkey sausages, beef/lamb stock → chicken stock. Written for the
// library in English and Portuguese (Portugal). Most of them batch, freeze and travel.
import type { Curated } from './types.ts';

const RICE_EN = 'Rinse the rice and cook it in plenty of boiling salted water for 25–30 minutes, until tender; drain.';
const RICE_PT = 'Passe o arroz por água e coza-o em bastante água a ferver com sal durante 25–30 minutos, até estar macio; escorra.';

export const MINCE: Curated[] = [
  {
    id: '52770',
    serves: 4,
    time: 40,
    cuisine: 'italian',
    meal: ['lunch', 'dinner'],
    tags: ['batch', 'freezes'],
    name: { en: 'Turkey Bolognese with Courgetti', pt: 'Bolonhesa de peru com esparguete de courgette' },
    desc: { en: 'A rich mushroom, tomato and oregano turkey ragù over spiralised courgette', pt: 'Um ragu de peru com cogumelos, tomate e orégãos sobre courgette em esparguete' },
    steps: {
      en: [
        'Put the onions and oil in a large pan and cook over a fairly high heat for 3–4 minutes. Add the garlic and turkey mince and cook until browned, breaking up the mince.',
        'Add the mushrooms and oregano and cook for 2 minutes. Stir in the tomatoes, stock, tomato purée, Worcestershire sauce and some seasoning.',
        'Bring to the boil, then cover and simmer for 25 minutes, stirring now and then.',
        'Just before serving, toss the courgetti in a hot dry pan for 2–3 minutes, until just tender. Serve with the sauce and the grated cheese.',
      ],
      pt: [
        'Ponha a cebola e o azeite num tacho grande e cozinhe em lume bastante forte 3–4 minutos. Junte o alho e a carne picada de peru e deixe alourar, desfazendo a carne.',
        'Junte os cogumelos e os orégãos e cozinhe 2 minutos. Envolva o tomate, o caldo, o concentrado de tomate, o molho inglês e tempere.',
        'Deixe levantar fervura, tape e deixe apurar em lume brando 25 minutos, mexendo de vez em quando.',
        'Mesmo antes de servir, salteie o esparguete de courgette numa frigideira seca bem quente 2–3 minutos, até ficar quase macio. Sirva com o molho e o queijo ralado.',
      ],
    },
    notes: {
      en: 'Turkey mince replaces the beef, chicken stock the beef stock, courgette spaghetti the pasta and grated light cheese the parmesan (rules). The sauce freezes well; make the courgetti fresh.',
      pt: 'A carne picada de peru substitui a de vaca, o caldo de galinha o de carne, o esparguete de courgette a massa e o queijo light ralado o parmesão (regras). O molho congela bem; faça o esparguete de courgette na hora.',
    },
    fix: { 0: { prep: ['chopped'] }, 2: { prep: ['crushed'] }, 3: { prep: [] }, 4: { prep: ['sliced'] }, 6: { food: 'tomato-canned' }, 11: { q: 4, u: 'tbsp', prep: ['to serve'] } },
  },
  {
    id: '53281',
    serves: 4,
    time: 30,
    cuisine: 'north-african',
    meal: ['lunch', 'dinner'],
    tags: ['batch', 'freezes', 'portable', 'night-shift'],
    name: { en: 'Algerian Turkey Kefta in Tomato Sauce', pt: 'Kefta de peru à argelina em molho de tomate' },
    desc: { en: 'Garlicky little meatballs browned crisp, then bathed in a ras el hanout tomato sauce', pt: 'Almôndegas pequenas com alho, alouradas e estaladiças, num molho de tomate com ras el hanout' },
    steps: {
      en: [
        'Mix the turkey mince with half the garlic, 1 tbsp of the onion and some salt and pepper until well combined. Shape into 12–14 small oblong meatballs.',
        'Heat a large frying pan over a medium-high heat and brown the meatballs in batches for about 10 minutes, until crisp on the outside and cooked through. Set aside in a serving dish.',
        'Lower the heat, add the rest of the onion to the pan, season and cook for 5 minutes, until soft. Add the rest of the garlic for 30 seconds, then the tomatoes, parsley, ras el hanout and water.',
        'Cook for 5 minutes, until the tomatoes are soft, and pour the sauce over the meatballs.',
      ],
      pt: [
        'Misture a carne picada de peru com metade do alho, 1 c. sopa da cebola, sal e pimenta até ficar bem ligado. Molde 12–14 almôndegas pequenas e alongadas.',
        'Aqueça uma frigideira grande em lume médio-forte e aloure as almôndegas em várias vezes, cerca de 10 minutos, até estarem estaladiças por fora e cozinhadas. Reserve numa travessa.',
        'Baixe o lume, junte o resto da cebola à frigideira, tempere e cozinhe 5 minutos, até amolecer. Junte o resto do alho durante 30 segundos e depois o tomate, a salsa, o ras el hanout e a água.',
        'Cozinhe 5 minutos, até o tomate estar macio, e deite o molho sobre as almôndegas.',
      ],
    },
    notes: {
      en: 'Turkey mince replaces the beef (rule). The ras el hanout is in the method but missing from TheMealDB’s list, so it is added. Freezes well in its sauce; good in a box with rice or bread.',
      pt: 'A carne picada de peru substitui a de vaca (regra). O ras el hanout está no método mas falta na lista do TheMealDB, por isso foi acrescentado. Congela bem no molho; bom na marmita com arroz ou pão.',
    },
    fix: { 2: { prep: ['finely chopped'] }, 5: { prep: ['chopped'] }, 6: { q: 1, u: 'tbsp', prep: ['chopped'] } },
    add: [{ food: 'ras-el-hanout', q: 1, u: 'tsp' }],
  },
  {
    id: '52845',
    serves: 4,
    time: 40,
    cuisine: 'british',
    meal: ['lunch', 'dinner'],
    tags: ['oven', 'batch', 'freezes', 'portable', 'night-shift', 'high-fibre'],
    name: { en: 'Mini Turkey Meatloaves with Barbecue Beans', pt: 'Mini rolos de carne de peru com feijão barbecue' },
    desc: { en: 'Lean turkey loaves glazed with barbecue sauce, baked with smoky white beans', pt: 'Rolos de peru magros pincelados com molho barbecue, no forno com feijão-branco fumado' },
    steps: {
      en: [
        'Heat the oven to 180 °C (fan 160 °C). Heat the oil in a large frying pan and cook the onion for 8 minutes, until soft. Stir in the garlic, Worcestershire sauce and 2 tsp of the tomato purée and leave to cool for a few minutes.',
        'Mix the turkey mince, egg, breadcrumbs and onion mixture in a large bowl and season well. Shape into 4 small loaves and put them in a large roasting tin.',
        'Brush the loaves with half the barbecue sauce and bake for 20 minutes.',
        'Meanwhile, mix the beans with the rest of the barbecue sauce and tomato purée and a splash of water, and season. Scatter around the loaves and bake for 10 minutes more, until the meatloaves are cooked through and the beans are hot.',
        'Scatter over the parsley and serve.',
      ],
      pt: [
        'Aqueça o forno a 180 °C (160 °C com ventilação). Aqueça o azeite numa frigideira grande e cozinhe a cebola 8 minutos, até amolecer. Envolva o alho, o molho inglês e 2 c. chá do concentrado de tomate e deixe arrefecer uns minutos.',
        'Misture a carne picada de peru, o ovo, o pão ralado e a cebolada numa taça grande e tempere bem. Molde 4 rolos pequenos e ponha-os num tabuleiro grande.',
        'Pincele os rolos com metade do molho barbecue e leve ao forno 20 minutos.',
        'Entretanto, misture o feijão com o resto do molho barbecue e do concentrado de tomate e um pouco de água, e tempere. Espalhe à volta dos rolos e deixe mais 10 minutos no forno, até os rolos estarem cozinhados e o feijão quente.',
        'Espalhe a salsa por cima e sirva.',
      ],
    },
    notes: {
      en: 'Four small loaves instead of one big one cook in 30 minutes instead of 45, keeping it within the 45-minute rule. Slice cold for a box; the loaves freeze well.',
      pt: 'Quatro rolos pequenos em vez de um grande cozinham em 30 minutos em vez de 45, dentro da regra dos 45 minutos. Fatie-os frios para a marmita; os rolos congelam bem.',
    },
    fix: { 1: { prep: ['finely chopped'] }, 2: { prep: ['crushed'] }, 6: { prep: ['beaten'] }, 10: { prep: ['chopped'] } },
  },
  {
    id: '53095',
    serves: 6,
    time: 45,
    cuisine: 'middle-eastern',
    meal: ['lunch', 'dinner'],
    tags: ['one-pot', 'batch', 'freezes', 'portable', 'night-shift'],
    name: { en: 'Syrian Rice with Spiced Turkey and Pine Nuts (Hashweh)', pt: 'Arroz sírio com peru, especiarias e pinhões (hashweh)' },
    desc: { en: 'Brown rice cooked in stock with allspice- and cinnamon-scented turkey, topped with toasted pine nuts', pt: 'Arroz integral cozido em caldo com peru perfumado com pimenta-da-jamaica e canela, com pinhões torrados por cima' },
    steps: {
      en: [
        'Heat 2 tbsp of the oil in a large pan over a medium-high heat. Add the turkey mince with the salt, allspice, cinnamon and pepper and cook, breaking it up, for 7–10 minutes, until browned.',
        'Stir in the stock and rice and bring to the boil. Lower the heat, cover and cook for 30–35 minutes, until the rice is tender and the liquid absorbed.',
        'Meanwhile, heat the rest of the oil in a small frying pan and toast the pine nuts for 3–5 minutes, until golden.',
        'Fork the pine nuts through the rice and serve.',
      ],
      pt: [
        'Aqueça 2 c. sopa do azeite num tacho grande em lume médio-forte. Junte a carne picada de peru com o sal, a pimenta-da-jamaica, a canela e a pimenta e cozinhe, desfazendo-a, 7–10 minutos, até alourar.',
        'Junte o caldo e o arroz e deixe levantar fervura. Baixe o lume, tape e coza 30–35 minutos, até o arroz estar macio e o líquido absorvido.',
        'Entretanto, aqueça o resto do azeite numa frigideira pequena e torre os pinhões 3–5 minutos, até dourarem.',
        'Envolva os pinhões no arroz com um garfo e sirva.',
      ],
    },
    notes: {
      en: 'Turkey mince replaces the beef, olive oil the butter (less of it: 3 tbsp in all instead of 6) and brown rice the white rice, which needs 30–35 minutes instead of 20 (rules). Salt and pine nuts are trimmed a little. Freezes well.',
      pt: 'A carne picada de peru substitui a de vaca, o azeite a manteiga (menos: 3 c. sopa ao todo em vez de 6) e o arroz integral o arroz branco, que precisa de 30–35 minutos em vez de 20 (regras). O sal e os pinhões são um pouco reduzidos. Congela bem.',
    },
    fix: { 0: { q: 2, u: 'tbsp' }, 2: { q: 1, u: 'tsp' }, 8: { q: 1, u: 'tbsp' }, 9: { q: 40, u: 'g' } },
  },
  {
    id: '53488',
    serves: 4,
    time: 40,
    cuisine: 'eastern-european',
    meal: ['lunch', 'dinner'],
    tags: ['one-pot', 'batch', 'freezes', 'portable'],
    name: { en: 'Braised Cabbage with Turkey Mince', pt: 'Couve estufada com carne picada de peru' },
    desc: { en: 'Smoky paprika turkey, carrot and pepper braised with shredded cabbage', pt: 'Peru com pimentão fumado, cenoura e pimento, estufado com couve em tiras' },
    steps: {
      en: [
        'Heat the oil in a large deep frying pan or braiser over a medium heat. Add the turkey mince and cook for 3–4 minutes, breaking it up, until browned.',
        'Stir in the onion, carrots, pepper, garlic and tomato purée, season with the salt, pepper, smoked paprika and cumin and cook for 2–3 minutes, stirring often.',
        'Add the cabbage, vinegar and water, stir well, then cover and cook over a medium-low heat for 25 minutes, stirring now and then, until the cabbage is tender.',
        'Scatter over the parsley and serve.',
      ],
      pt: [
        'Aqueça o azeite numa frigideira grande e funda ou num tacho baixo em lume médio. Junte a carne picada de peru e cozinhe 3–4 minutos, desfazendo-a, até alourar.',
        'Envolva a cebola, as cenouras, o pimento, o alho e o concentrado de tomate, tempere com o sal, a pimenta, o pimentão-doce fumado e os cominhos e cozinhe 2–3 minutos, mexendo muitas vezes.',
        'Junte a couve, o vinagre e a água, mexa bem, tape e deixe estufar em lume médio-brando 25 minutos, mexendo de vez em quando, até a couve estar macia.',
        'Espalhe a salsa por cima e sirva.',
      ],
    },
    notes: {
      en: 'Turkey mince replaces the beef (rule); the salt and pepper are trimmed to a teaspoon each. Keeps 3 days in the fridge and freezes well.',
      pt: 'A carne picada de peru substitui a de vaca (regra); o sal e a pimenta ficam numa colher de chá cada. Aguenta 3 dias no frigorífico e congela bem.',
    },
    fix: {
      2: { prep: ['chopped'] },
      3: { prep: ['diced'] },
      4: { prep: ['diced'] },
      6: { prep: ['finely chopped'] },
      7: { q: 1, u: 'tsp' },
      8: { q: 1, u: 'tsp' },
      11: { q: 0.5, u: 'piece', prep: ['shredded'] },
    },
  },
  {
    id: '53125',
    serves: 3,
    time: 35,
    cuisine: 'nordic',
    meal: ['lunch', 'dinner'],
    tags: ['freezes', 'portable'],
    name: { en: 'Norwegian Turkey Karbonader with Soft Onions, Potatoes and Peas', pt: 'Karbonader de peru à norueguesa com cebolada, batata e ervilhas' },
    desc: { en: 'Nutmeg-scented turkey patties on slow-cooked onions, with boiled potatoes and peas', pt: 'Hambúrgueres de peru com noz-moscada sobre cebola cozinhada devagar, com batata cozida e ervilhas' },
    steps: {
      en: [
        'Boil the potatoes in salted water for 20 minutes, until tender, adding the peas for the last 3 minutes; drain.',
        'Meanwhile, grate half an onion and set it aside. Slice the rest and cook gently in a third of the oil for 15 minutes, until soft and golden.',
        'Mix the turkey mince with the grated onion, salt, pepper, nutmeg, cornflour and water. Shape into a log, cut into 6 patties and mark a light criss-cross on each.',
        'Heat the rest of the oil in a frying pan and brown the patties on both sides over a high heat, then lower the heat and cook for 3–4 minutes more, until cooked through.',
        'Serve the patties on the onions with the potatoes and peas.',
      ],
      pt: [
        'Coza as batatas em água com sal 20 minutos, até estarem macias, juntando as ervilhas nos últimos 3 minutos; escorra.',
        'Entretanto, rale meia cebola e reserve. Corte o resto às fatias e cozinhe em lume brando num terço do azeite durante 15 minutos, até ficar macia e dourada.',
        'Misture a carne picada de peru com a cebola ralada, o sal, a pimenta, a noz-moscada, o amido de milho e a água. Molde um rolo, corte 6 hambúrgueres e marque uma grelha leve em cada um.',
        'Aqueça o resto do azeite numa frigideira e aloure os hambúrgueres dos dois lados em lume forte; baixe o lume e cozinhe mais 3–4 minutos, até estarem cozinhados.',
        'Sirva os hambúrgueres sobre a cebolada com as batatas e as ervilhas.',
      ],
    },
    notes: {
      en: 'Turkey mince replaces the beef and olive oil the butter (rules). The original says to serve with potatoes and peas, so they are added. Cold patties are good on rye bread for lunch.',
      pt: 'A carne picada de peru substitui a de vaca e o azeite a manteiga (regras). O original manda servir com batata e ervilhas, por isso foram acrescentadas. Os hambúrgueres frios ficam bem em pão de centeio ao almoço.',
    },
    add: [
      { food: 'potato', q: 450, u: 'g', prep: ['peeled'] },
      { food: 'peas', q: 150, u: 'g', prep: ['to serve'] },
    ],
  },
  {
    id: '52997',
    serves: 4,
    time: 30,
    cuisine: 'vietnamese',
    meal: ['lunch', 'dinner'],
    tags: ['portable'],
    name: { en: 'Turkey Bánh Mì Bowls with Sriracha Mayo and Pickled Cucumber', pt: 'Taças bánh mì de peru com maionese de sriracha e pepino em pickle' },
    desc: { en: 'Garlicky soy turkey on brown rice with quick-pickled cucumber, carrot and a spicy dressing', pt: 'Peru com soja e alho sobre arroz integral, com pepino em pickle rápido, cenoura e um molho picante' },
    steps: {
      en: [
        RICE_EN,
        'Mix the cucumber with the juice of half the lime, the sugar and a pinch of salt. In a small bowl, mix the light mayonnaise with a pinch of the garlic, a squeeze of lime and as much sriracha as you like.',
        'Heat a large non-stick frying pan over a medium-high heat and cook the onion for 3 minutes. Add the turkey mince and the rest of the garlic and cook, breaking it up, for 5–6 minutes, until browned. Stir in the soy sauce and cook for 1 minute.',
        'Divide the rice between bowls and top with the turkey, cucumber (drained) and carrot. Drizzle with the sriracha mayo and serve with the rest of the lime.',
      ],
      pt: [
        RICE_PT,
        'Misture o pepino com o sumo de meia lima, o açúcar e uma pitada de sal. Numa taça pequena, misture a maionese light com uma pitada do alho, umas gotas de lima e a sriracha que quiser.',
        'Aqueça uma frigideira antiaderente grande em lume médio-forte e cozinhe a cebola 3 minutos. Junte a carne picada de peru e o resto do alho e cozinhe, desfazendo-a, 5–6 minutos, até alourar. Envolva o molho de soja e cozinhe 1 minuto.',
        'Divida o arroz pelas taças e cubra com o peru, o pepino (escorrido) e a cenoura. Regue com a maionese de sriracha e sirva com o resto da lima.',
      ],
    },
    notes: {
      en: 'Turkey mince replaces the beef and brown rice the white rice (rules); light mayonnaise is used (a recipe choice). The mayonnaise, sriracha and sugar are in the method but not in TheMealDB’s list, so they are added. Pack the cucumber and sauce separately for a box.',
      pt: 'A carne picada de peru substitui a de vaca e o arroz integral o arroz branco (regras); usa-se maionese light (uma escolha da receita). A maionese, a sriracha e o açúcar estão no método mas não na lista do TheMealDB, por isso foram acrescentados. Para levar, ponha o pepino e o molho à parte.',
    },
    fix: { 0: { q: 250, u: 'g' }, 1: { prep: ['diced'] }, 2: { prep: ['in wedges'] }, 3: { prep: ['finely chopped'] }, 4: { prep: ['thinly sliced'] }, 5: { prep: ['grated'] }, 7: { q: 3, u: 'tbsp' } },
    add: [
      { food: 'light-mayo', q: 4, u: 'tbsp' },
      { food: 'hot-sauce', q: 2, u: 'tsp' },
      { food: 'sugar', q: 0.5, u: 'tsp' },
    ],
  },
  {
    id: '52972',
    serves: 6,
    time: 45,
    cuisine: 'north-african',
    meal: ['lunch', 'dinner'],
    tags: ['soup', 'batch', 'freezes', 'high-fibre'],
    name: { en: 'Tunisian Turkey, Chickpea and Spinach Soup', pt: 'Sopa tunisina de peru, grão e espinafres' },
    desc: { en: 'A harissa and cumin broth with turkey mince, chickpeas, spinach and brown rice', pt: 'Um caldo de harissa e cominhos com carne picada de peru, grão, espinafres e arroz integral' },
    steps: {
      en: [
        'Brown the turkey mince in a large casserole over a high heat, breaking it up, then lift it out, leaving about 1 tbsp of fat in the pan.',
        'Lower the heat to medium, add the garlic, onion and spinach and cook for about 5 minutes, until the onion is translucent and the spinach wilted.',
        'Return the turkey with the tomato purée, cumin, harissa, stock, chickpeas, lemon juice, salt, pepper and rice. Bring to the boil and simmer gently for 30 minutes, until the rice is tender.',
      ],
      pt: [
        'Aloure a carne picada de peru num tacho grande em lume forte, desfazendo-a, e retire-a, deixando cerca de 1 c. sopa de gordura no tacho.',
        'Baixe para lume médio, junte o alho, a cebola e os espinafres e cozinhe cerca de 5 minutos, até a cebola ficar translúcida e os espinafres murchos.',
        'Volte a pôr o peru com o concentrado de tomate, os cominhos, a harissa, o caldo, o grão, o sumo de limão, sal, pimenta e o arroz. Deixe levantar fervura e coza em lume brando 30 minutos, até o arroz estar macio.',
      ],
    },
    notes: {
      en: 'Turkey mince replaces the lamb and brown rice the macaroni (rules); the rice goes in with the rest so it is all done in 30 minutes. Freezes well.',
      pt: 'A carne picada de peru substitui a de borrego e o arroz integral o macarrão (regras); o arroz entra com o resto, para estar tudo pronto em 30 minutos. Congela bem.',
    },
    fix: { 2: { prep: ['chopped'] }, 9: { food: 'lemon', q: 0.5, u: 'piece', part: 'juice' } },
  },
  {
    id: '53010',
    serves: 4,
    time: 25,
    cuisine: 'greek',
    meal: ['lunch', 'dinner'],
    tags: ['grill', 'freezes'],
    name: { en: 'Turkey and Bulgur Burgers with Tzatziki', pt: 'Hambúrgueres de peru e bulgur com tzatziki' },
    desc: { en: 'Cumin, coriander and paprika turkey burgers in wholemeal buns with minty soy tzatziki', pt: 'Hambúrgueres de peru com cominhos, coentros e colorau em pão integral, com tzatziki de soja e hortelã' },
    steps: {
      en: [
        'Put the bulgur in a pan, cover with water and boil for 10 minutes. Drain well in a sieve, pressing out the water.',
        'Make the tzatziki: squeeze the juice out of the cucumber and mix it into the soy yoghurt with the mint and a little salt.',
        'Work the bulgur into the turkey mince with the spices, garlic and seasoning, then shape into 4 burgers.',
        'Brush with the oil and cook in a griddle pan or on the barbecue for about 5 minutes on each side, until cooked through. Serve in the buns with the tzatziki, tomato and onion.',
      ],
      pt: [
        'Ponha o bulgur num tacho, cubra com água e coza 10 minutos. Escorra bem num passador, pressionando para tirar a água.',
        'Faça o tzatziki: esprema o suco do pepino e misture-o no iogurte de soja com a hortelã e um pouco de sal.',
        'Envolva o bulgur na carne picada de peru com as especiarias, o alho e tempero, e molde 4 hambúrgueres.',
        'Pincele com o azeite e grelhe numa grelha de ferro ou no churrasco cerca de 5 minutos de cada lado, até estarem cozinhados. Sirva no pão com o tzatziki, o tomate e a cebola.',
      ],
    },
    notes: {
      en: 'Turkey mince replaces the lamb and soy yoghurt the Greek yoghurt (rules); the buns are wholemeal. The tomato and onion are in the method but not in TheMealDB’s list, so they are added. The raw burgers freeze well.',
      pt: 'A carne picada de peru substitui a de borrego e o iogurte de soja o iogurte grego (regras); o pão é integral. O tomate e a cebola estão no método mas não na lista do TheMealDB, por isso foram acrescentados. Os hambúrgueres crus congelam bem.',
    },
    fix: { 6: { q: 1, u: 'tbsp' }, 8: { q: 0.5, u: 'piece', prep: ['grated'] }, 10: { prep: ['chopped'] } },
    add: [
      { food: 'tomato', q: 2, u: 'piece', prep: ['sliced'] },
      { food: 'red-onion', q: 0.5, u: 'piece', prep: ['thinly sliced'] },
    ],
  },
  {
    id: '52848',
    serves: 4,
    time: 45,
    cuisine: 'british',
    meal: ['lunch', 'dinner'],
    tags: ['stew', 'one-pot', 'batch', 'freezes', 'high-fibre'],
    name: { en: 'Turkey Sausage and Butter Bean Hotpot', pt: 'Guisado de salsichas de peru e feijão-manteiga' },
    desc: { en: 'Browned turkey sausages simmered with butter beans in a tomato, treacle and mustard sauce', pt: 'Salsichas de peru alouradas e cozinhadas com feijão-manteiga num molho de tomate, melaço e mostarda' },
    steps: {
      en: [
        'Brown the turkey sausages all over in a large casserole, about 10 minutes (they release little fat, so add a few drops of water if they stick).',
        'Add the passata and stir well, then the beans, treacle and mustard.',
        'Bring to a simmer, cover and cook for 30 minutes. Season and serve with the bread.',
      ],
      pt: [
        'Aloure as salsichas de peru por todos os lados num tacho grande, cerca de 10 minutos (largam pouca gordura, por isso junte umas gotas de água se pegarem).',
        'Junte a polpa de tomate e mexa bem; depois o feijão, o melaço e a mostarda.',
        'Deixe levantar fervura em lume brando, tape e cozinhe 30 minutos. Tempere e sirva com o pão.',
      ],
    },
    notes: {
      en: 'Turkey sausages replace the pork ones (rule). TheMealDB’s “1 jar of tomato sauce” is about 500 ml of passata. The original suggests crusty bread or rice: wholegrain bread is added. Freezes well.',
      pt: 'As salsichas de peru substituem as de porco (regra). O “1 frasco de molho de tomate” do TheMealDB são cerca de 500 ml de polpa de tomate. O original sugere pão ou arroz: junta-se pão integral. Congela bem.',
    },
    fix: { 1: { q: 500, u: 'ml' } },
    add: [{ food: 'wholegrain-bread', q: 4, u: 'slice', prep: ['to serve'] }],
  },
];
