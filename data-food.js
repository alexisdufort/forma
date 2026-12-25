/* Forma: food data.
   Values per 100 g: k kcal, p protein, c carbs (without fibre), f fat, b fibre.
   Meat, fish and potatoes are raw weights. Rice, groats, oats and pasta are dry weights.
   u = grams per piece, for foods you count instead of weigh. */
const FOODS = {
  // meat, fish, eggs
  chicken:   {en:'Chicken breast', pl:'Pierś z kurczaka', k:108,p:22.5,c:0,f:2,b:0, a:'meat'},
  thigh:     {en:'Chicken thigh fillet, no skin', pl:'Filet z udka kurczaka bez skóry', k:125,p:19,c:0,f:5.5,b:0, a:'meat'},
  turkey:    {en:'Lean turkey mince', pl:'Mięso mielone z indyka', k:120,p:20,c:0,f:4.5,b:0, a:'meat'},
  beef:      {en:'Lean stewing beef', pl:'Wołowina gulaszowa, chuda', k:134,p:21,c:0,f:5.5,b:0, a:'meat'},
  salmon:    {en:'Salmon fillet', pl:'Filet z łososia', k:206,p:20,c:0,f:14,b:0, a:'fish'},
  cod:       {en:'Cod fillet', pl:'Filet z dorsza', k:76,p:17.8,c:0,f:.5,b:0, a:'fish'},
  mackerel:  {en:'Smoked mackerel', pl:'Makrela wędzona', k:222,p:20.7,c:0,f:15.5,b:0, a:'fish'},
  prawns:    {en:'Prawns, frozen', pl:'Krewetki mrożone', k:80,p:18,c:0,f:.8,b:0, a:'frozen'},
  eggs:      {en:'Eggs, size L', pl:'Jajka L', k:140,p:12.5,c:.6,f:9.7,b:0, a:'dairy', u:56, un:['egg','eggs']},
  whites:    {en:'Egg whites, carton', pl:'Białko jaj w płynie', k:48,p:11,c:.7,f:0,b:0, a:'dairy'},
  // lactose-free dairy
  skyr:      {en:'Skyr, plain, lactose-free', pl:'Skyr naturalny bez laktozy', k:65,p:12,c:4,f:0,b:0, a:'dairy'},
  twarog:    {en:'Half-fat twaróg, lactose-free', pl:'Twaróg półtłusty bez laktozy', k:115,p:16,c:3.8,f:4,b:0, a:'dairy'},
  cottage:   {en:'Cottage cheese, lactose-free', pl:'Serek wiejski bez laktozy', k:97,p:11,c:2,f:5,b:0, a:'dairy'},
  milk:      {en:'Milk 1.5%, lactose-free', pl:'Mleko 1,5% bez laktozy', k:46,p:3.4,c:4.8,f:1.5,b:0, a:'dairy'},
  parmesan:  {en:'Parmesan or Grana Padano', pl:'Parmezan / Grana Padano', k:390,p:33,c:0,f:28,b:0, a:'dairy'},
  whey:      {en:'Whey isolate', pl:'Izolat białka serwatkowego (WPI)', k:365,p:86,c:2,f:1.5,b:0, a:'extra'},
  // carbs, all naturally or labelled gluten-free
  rice:      {en:'Basmati or jasmine rice', pl:'Ryż basmati / jaśminowy', k:349,p:7.5,c:78,f:.7,b:1.3, a:'dry'},
  buckwheat: {en:'Roasted buckwheat', pl:'Kasza gryczana palona', k:344,p:12.6,c:63.5,f:3.1,b:6, a:'dry'},
  oats:      {en:'Gluten-free oats', pl:'Płatki owsiane bezglutenowe', k:371,p:13,c:59,f:7,b:10, a:'dry'},
  pasta:     {en:'Gluten-free pasta', pl:'Makaron bezglutenowy', k:355,p:7,c:78,f:1.2,b:2, a:'dry'},
  gfbread:   {en:'Gluten-free bread', pl:'Chleb bezglutenowy', k:247,p:4.5,c:45,f:4,b:7, a:'dry', u:35, un:['slice','slices']},
  ricecakes: {en:'Rice cakes', pl:'Wafle ryżowe', k:385,p:8,c:81,f:2.8,b:3, a:'dry', u:9, un:['cake','cakes']},
  potato:    {en:'Potatoes', pl:'Ziemniaki', k:77,p:2,c:16,f:.1,b:2, a:'veg'},
  lentils:   {en:'Red lentils', pl:'Soczewica czerwona', k:335,p:24,c:50,f:1.5,b:11, a:'dry'},
  beans:     {en:'Kidney beans, drained', pl:'Fasola czerwona z puszki', k:106,p:7.5,c:14,f:.6,b:7, a:'cans'},
  chickpeas: {en:'Chickpeas, drained', pl:'Ciecierzyca z puszki', k:131,p:7,c:17,f:2.5,b:6.5, a:'cans'},
  corn:      {en:'Sweetcorn, drained', pl:'Kukurydza z puszki', k:88,p:2.7,c:15,f:1.5,b:2.5, a:'cans'},
  honey:     {en:'Honey', pl:'Miód', k:322,p:.3,c:80,f:0,b:0, a:'extra'},
  // fruit
  banana:    {en:'Banana', pl:'Banan', k:92,p:1.1,c:20.5,f:.3,b:2.6, a:'fruit', u:120, un:['banana','bananas']},
  berries:   {en:'Frozen berries', pl:'Mrożone owoce jagodowe', k:47,p:1,c:8,f:.4,b:4, a:'frozen'},
  apple:     {en:'Apple', pl:'Jabłko', k:52,p:.3,c:11.4,f:.2,b:2.4, a:'fruit', u:170, un:['apple','apples']},
  // vegetables
  mixveg:    {en:'Frozen vegetable mix', pl:'Mieszanka warzyw mrożonych', k:38,p:2,c:5.2,f:.3,b:3.2, a:'frozen'},
  broccoli:  {en:'Broccoli', pl:'Brokuły', k:32,p:3,c:3,f:.4,b:3, a:'frozen'},
  greenbeans:{en:'Green beans', pl:'Fasolka szparagowa', k:31,p:1.9,c:4,f:.1,b:3.2, a:'frozen'},
  spinach:   {en:'Spinach', pl:'Szpinak', k:22,p:2.6,c:.8,f:.4,b:2.2, a:'frozen'},
  tomato:    {en:'Tomatoes', pl:'Pomidory', k:19,p:.9,c:2.9,f:.2,b:1.2, a:'veg'},
  pepper:    {en:'Peppers', pl:'Papryka', k:32,p:1.2,c:5.2,f:.3,b:2, a:'veg'},
  onion:     {en:'Onions', pl:'Cebula', k:38,p:1.4,c:6.9,f:.1,b:1.7, a:'veg'},
  courgette: {en:'Courgette', pl:'Cukinia', k:18,p:1.2,c:2.2,f:.2,b:1, a:'veg'},
  mushroom:  {en:'Mushrooms', pl:'Pieczarki', k:24,p:2.7,c:1.5,f:.4,b:2, a:'veg'},
  beetroot:  {en:'Cooked beetroot', pl:'Buraki gotowane', k:44,p:1.7,c:8,f:.1,b:2.2, a:'veg'},
  cabbage:   {en:'White or red cabbage', pl:'Kapusta biała / czerwona', k:29,p:1.3,c:4.5,f:.1,b:2.5, a:'veg'},
  radish:    {en:'Radishes and chives', pl:'Rzodkiewki i szczypiorek', k:20,p:1.2,c:2.4,f:.2,b:1.8, a:'veg'},
  gherkins:  {en:'Fermented cucumbers', pl:'Ogórki kiszone', k:12,p:.8,c:1.5,f:.1,b:.8, a:'cans'},
  passata:   {en:'Tomato passata', pl:'Passata pomidorowa', k:33,p:1.4,c:5.3,f:.2,b:1.6, a:'cans'},
  // fats, nuts, extras
  olive:     {en:'Olive oil', pl:'Oliwa z oliwek', k:884,p:0,c:0,f:100,b:0, a:'extra'},
  rapeseed:  {en:'Rapeseed oil', pl:'Olej rzepakowy', k:884,p:0,c:0,f:100,b:0, a:'extra'},
  walnuts:   {en:'Walnuts', pl:'Orzechy włoskie', k:686,p:15,c:7,f:65,b:6.5, a:'extra'},
  brazil:    {en:'Brazil nut', pl:'Orzech brazylijski', k:685,p:14,c:4,f:67,b:7.5, a:'extra', u:5, un:['nut','nuts']},
  flax:      {en:'Ground flaxseed', pl:'Siemię lniane mielone', k:510,p:20,c:3,f:41,b:27, a:'extra'},
  coconut:   {en:'Light coconut milk', pl:'Mleczko kokosowe light', k:75,p:.7,c:2,f:7,b:0, a:'cans'},
  choc:      {en:'Dark chocolate 85%', pl:'Gorzka czekolada 85%', k:605,p:10,c:22,f:48,b:13, a:'extra'},
  tamari:    {en:'Tamari (gluten-free soy sauce)', pl:'Sos sojowy tamari bez glutenu', k:60,p:10,c:4,f:0,b:0, a:'extra'}
};

const AISLES = {meat:'Meat',fish:'Fish',dairy:'Eggs and lactose-free dairy',veg:'Vegetables',fruit:'Fruit',frozen:'Frozen',dry:'Rice, groats, bread',cans:'Jars and cans',extra:'Oils, nuts, extras'};

/* Ingredient: [food, grams, flex]. flex 1 = carb portion that grows or shrinks with your
   calorie target, 0.5 = moves half as much, none = fixed. */
const MEALS = {
  // ---------- breakfast
  skyrBowl:{slot:'breakfast', n:'Skyr, oats and berries', t:5, cold:1, c1:'#5E5CE6', ic:'bowl',
    ing:[['skyr',250],['oats',40,1],['berries',150],['walnuts',15,.5],['flax',10],['brazil',5]],
    steps:['Thaw the berries overnight, or microwave them for 1 minute.','Mix the skyr with the oats and flaxseed.','Top with the berries and nuts.'],
    tip:'One Brazil nut covers your selenium for the day. Don\'t eat more than two.'},
  overnightOats:{slot:'breakfast', n:'Overnight protein oats', t:3, eve:1, cold:1, c1:'#AC8E68', ic:'jar',
    ing:[['oats',45,1],['whey',30],['milk',200],['flax',10],['apple',170],['walnuts',10,.5]],
    steps:['The night before, stir oats, whey, flaxseed and milk in a jar.','Leave it in the fridge.','In the morning, add grated or diced apple and cinnamon.'],
    tip:'Make two jars at once. The second keeps for 2 days.'},
  eggsToast:{slot:'breakfast', n:'Eggs on toast with tomatoes', t:10, c1:'#FF9F0A', ic:'egg',
    ing:[['eggs',168],['whites',100],['gfbread',70,1],['tomato',150],['gherkins',80],['olive',3,.5]],
    steps:['Scramble the eggs and egg whites in a non-stick pan on medium heat.','Toast the bread.','Serve with tomatoes and fermented cucumbers.'],
    tip:'The egg whites add 11 g of protein and almost no calories.'},
  twarozek:{slot:'breakfast', n:'Twarożek with radish and chives', t:6, cold:1, c1:'#30B0C7', ic:'bowl',
    ing:[['twarog',200],['radish',80],['tomato',100],['gfbread',70,1],['walnuts',12,.5]],
    steps:['Mash the twaróg with 2 spoons of water until creamy.','Mix in radish, chives, salt and pepper.','Eat it on toast with tomato.'],
    tip:'A slow-digesting protein, so it keeps you full until lunch.'},
  shakshuka:{slot:'breakfast', n:'Shakshuka with chickpeas', t:20, c1:'#FF3B30', ic:'pan',
    ing:[['eggs',168],['whites',60],['passata',200],['pepper',120],['onion',50],['chickpeas',60,1],['olive',4,.5],['gfbread',35,1]],
    steps:['Soften the onion and pepper in the oil for 6 minutes.','Add passata, chickpeas, cumin and smoked paprika. Simmer 5 minutes.','Stir in the egg whites, make three wells and crack in the eggs.','Cover for 5 minutes, until the whites are set.'],
    tip:'Your slow Sunday brunch.'},

  // ---------- lunches, built for batch cooking
  chickenRice:{slot:'main', batch:1, n:'Chicken, rice and roasted vegetables', t:35, c1:'#FF9500', ic:'bowl',
    ing:[['thigh',190],['rice',70,1],['mixveg',250],['olive',10,.5]],
    steps:['Heat the oven to 210°C.','Season the chicken with paprika, garlic, salt and pepper.','Roast the chicken and vegetables with the oil for 25 minutes.','Cook the rice, then divide everything into boxes.'],
    tip:'Add lemon juice and hot sauce after reheating, not before.'},
  turkeyChili:{slot:'main', batch:1, n:'Turkey and bean chilli', t:35, c1:'#D70015', ic:'pan',
    ing:[['turkey',160],['beans',90],['passata',150],['pepper',100],['onion',50],['corn',40],['rice',50,1],['olive',8,.5]],
    steps:['Brown the turkey in the oil over high heat.','Add onion and pepper for 5 minutes, then cumin, paprika, chilli and garlic.','Add passata, beans and corn. Simmer 20 minutes.','Serve on the rice.'],
    tip:'Best frozen meal in the plan. Make double when you have time.'},
  beefBuckwheat:{slot:'main', batch:1, n:'Beef goulash with buckwheat', t:90, c1:'#8E3B1F', ic:'pan',
    ing:[['beef',170],['buckwheat',65,1],['mushroom',100],['onion',60],['pepper',80],['passata',80],['gherkins',100],['rapeseed',8,.5]],
    steps:['Brown the beef in the oil in two rounds.','Add onion, mushrooms, pepper, paprika, bay leaf and allspice.','Add passata and 300 ml water. Simmer 75 minutes, or 35 in a pressure cooker.','Thicken with 1 teaspoon of potato starch, not flour.','Serve with buckwheat and fermented cucumbers.'],
    tip:'Iron, zinc and B12 for the week. Buckwheat has no gluten despite its name.'},
  lentilCurry:{slot:'main', batch:1, n:'Chicken and red lentil curry', t:30, c1:'#E0A100', ic:'pan',
    ing:[['chicken',150],['lentils',40],['rice',45,1],['coconut',80],['passata',100],['spinach',100],['onion',50],['rapeseed',8,.5]],
    steps:['Soften the onion in the oil. Add curry powder, ginger and garlic.','Add diced chicken and stir for 3 minutes.','Add lentils, passata, coconut milk and 200 ml water. Simmer 15 minutes.','Stir in the spinach. Serve on the rice.'],
    tip:'The lentils thicken the sauce and bring the fibre.'},
  roastChicken:{slot:'main', n:'Sunday roast chicken and slaw', t:50, c1:'#C77800', ic:'bowl',
    ing:[['thigh',180],['potato',270,1],['cabbage',150],['apple',85],['olive',7,.5],['skyr',40]],
    steps:['Heat the oven to 210°C. Toss potato wedges with half the oil, garlic and rosemary.','Roast the potatoes and chicken for 35 to 40 minutes.','Shred the cabbage and apple. Dress with skyr, the rest of the oil, vinegar and mustard.'],
    tip:'You can trade this meal for your one restaurant meal of the week.'},

  // ---------- dinners, easy to digest after late training
  meatballPasta:{slot:'main', batch:1, late:1, n:'Turkey meatballs with pasta', t:30, c1:'#E8432E', ic:'pan',
    ing:[['turkey',155],['pasta',70,1],['passata',200],['courgette',100],['parmesan',15],['olive',7,.5]],
    steps:['Mix the turkey with grated courgette, garlic, oregano, salt and pepper. Roll into balls.','Bake at 220°C for 12 minutes.','Warm the passata with the oil and basil. Add the meatballs for 5 minutes.','Cook the pasta 1 minute less than the pack says, so it reheats well.'],
    tip:'Parmesan is naturally almost lactose-free.'},
  chickenBeet:{slot:'main', batch:1, late:1, n:'Chicken, potatoes and beetroot', t:35, c1:'#B0186F', ic:'bowl',
    ing:[['chicken',165],['potato',330,1],['beetroot',150],['skyr',50],['olive',12,.5]],
    steps:['Roast the diced potatoes with the oil at 210°C for 30 minutes.','Add the seasoned chicken for the last 18 minutes.','Mix skyr with dill, lemon and garlic. Serve with the beetroot.'],
    tip:'Potatoes fill you up more than any other carb in this plan.'},
  salmonPotato:{slot:'main', late:1, n:'Salmon, potatoes and green beans', t:25, c1:'#FF6961', ic:'fish',
    ing:[['salmon',145],['potato',330,1],['greenbeans',150],['skyr',50]],
    steps:['Boil or air-fry the potatoes.','Bake the salmon at 200°C for 12 minutes with lemon and dill.','Steam the beans. Mix skyr with dill and lemon for the sauce.'],
    tip:'This is an omega-3 day, so skip the capsule.', oily:1},
  codRice:{slot:'main', late:1, n:'Cod with rice and broccoli', t:20, c1:'#32ADE6', ic:'fish',
    ing:[['cod',210],['rice',70,1],['broccoli',200],['olive',15,.5]],
    steps:['Cook the rice.','Bake the cod at 200°C for 12 minutes with garlic, lemon and half the oil.','Steam the broccoli and finish with the rest of the oil.'],
    tip:'The lightest dinner here. Use it when training ends very late.'},
  prawnRice:{slot:'main', late:1, n:'Prawn egg-fried rice', t:12, c1:'#FF7F50', ic:'pan',
    ing:[['prawns',150],['eggs',112],['rice',65,1],['mixveg',200],['rapeseed',7,.5],['tamari',15]],
    steps:['Use cold cooked rice from your last batch if you have it.','Fry the prawns for 3 minutes in the oil and set aside.','Fry the vegetables, push them aside and scramble the eggs.','Add rice, prawns and tamari for 2 minutes.'],
    tip:'Twelve minutes from freezer to plate.'},
  mackerelPotato:{slot:'main', late:1, n:'Mackerel, potato and beetroot salad', t:20, cold:1, c1:'#0071A4', ic:'fish',
    ing:[['mackerel',90],['cottage',100],['potato',230,1],['beetroot',150],['gherkins',80],['radish',50]],
    steps:['Boil the potatoes and let them cool a little.','Flake the mackerel and remove the bones.','Mix everything with mustard, dill and lemon. Serve with the cottage cheese.'],
    tip:'The cheapest omega-3 in any Polish shop.', oily:1},
  omelette:{slot:'main', late:1, n:'Fridge omelette with potatoes', t:15, c1:'#FFB340', ic:'egg',
    ing:[['eggs',168],['whites',120],['potato',300,1],['spinach',100],['mushroom',100],['parmesan',10]],
    steps:['Microwave the diced potatoes for 6 minutes, then crisp them in a pan.','Cook the mushrooms and spinach.','Pour in eggs and whites. Finish with parmesan.'],
    tip:'Your backup when no food is prepared.'},

  // ---------- before the gym
  bananaRice:{slot:'pre', n:'Skyr, banana and rice cakes', t:3, cold:1, c1:'#FFCC00', ic:'banana',
    ing:[['skyr',200],['banana',120],['ricecakes',36,1],['honey',10]],
    steps:['Slice the banana over the skyr.','Spread the honey on the rice cakes.'],
    tip:'Low in fat and fibre, so it is out of the way before your first set.'},
  wheyOat:{slot:'pre', n:'Whey, oat and banana shake', t:3, cold:1, c1:'#A2845E', ic:'shake',
    ing:[['whey',30],['banana',120],['oats',35,1],['milk',150]],
    steps:['Blend everything with 200 ml water and a pinch of salt.'],
    tip:'The easiest option when you come straight from work.'},
  cottageRice:{slot:'pre', n:'Cottage cheese, apple and rice cakes', t:3, cold:1, c1:'#64D2FF', ic:'bowl',
    ing:[['cottage',200],['ricecakes',36,1],['apple',170],['honey',8]],
    steps:['Spread the cottage cheese on the rice cakes.','Add apple slices, honey and cinnamon.'],
    tip:'Eat it at least 2 hours before training. It has a little more fat.'},

  // ---------- rest-day snack
  skyrChoc:{slot:'snack', n:'Skyr, berries and dark chocolate', t:2, cold:1, c1:'#6E3B23', ic:'bowl',
    ing:[['skyr',200],['berries',100],['choc',10],['honey',5]],
    steps:['Top the skyr with berries and grated chocolate.'],
    tip:'Sweet, filling and planned. That beats an unplanned dessert.'},

  // ---------- no kitchen: estimates, used in busy and travel mode
  grabLunch:{slot:'main', grab:1, n:'Shop-bought lunch', c1:'#34C759', ic:'bag', est:{k:640,p:46,c:68,f:19,b:7},
    steps:['Pick 40 g or more of protein: grilled chicken, tuna in water, eggs or lactose-free skyr.','Add one carb: rice, potatoes, corn cakes or 2 bananas.','Add one bag of salad or raw vegetables.','Check the label for "pszenica" (wheat) and "laktoza".'],
    tip:'Works in Żabka, Biedronka, Lidl and most canteens.'},
  grabPre:{slot:'pre', grab:1, n:'Drinkable skyr and banana', c1:'#FFCC00', ic:'bag', est:{k:370,p:28,c:58,f:3,b:4},
    steps:['One lactose-free drinkable skyr (about 330 g).','One banana and 3 or 4 rice cakes.'],
    tip:'Every Żabka sells something close to this.'},
  hotelBreakfast:{slot:'breakfast', grab:1, n:'Hotel breakfast', c1:'#FF9F0A', ic:'egg', est:{k:540,p:42,c:42,f:22,b:7},
    steps:['3 eggs, plus lean ham or smoked salmon.','One fruit and one bowl of vegetables.','One carb: potatoes, fruit or rice cakes from your bag.','Skip pastries, juice and sweet yoghurt.'],
    tip:'Eat the protein first. The buffet gets less tempting.'},
  travelMain:{slot:'main', grab:1, n:'Restaurant plate', c1:'#FF6961', ic:'fork', est:{k:700,p:48,c:62,f:28,b:7},
    steps:['Order grilled meat or fish, or a steak.','Potatoes or rice on the side. Ask for no breading and no flour in the sauce ("bez panierki, bez mąki").','Double vegetables or salad, with the dressing on the side.','Order water first.'],
    tip:'Ramen, pierogi, breaded schnitzel and most soups thickened with flour contain gluten.'}
};

const SLOTS = {breakfast:'Breakfast', lunch:'Lunch', pre:'Before the gym', dinner:'Dinner', snack:'Snack'};

/* Two-week rotation. 0 = Monday. */
const MENUS = {
  A:[
    {breakfast:'skyrBowl', lunch:'chickenRice', pre:'bananaRice', dinner:'meatballPasta'},
    {breakfast:'overnightOats', lunch:'chickenRice', pre:'cottageRice', dinner:'meatballPasta'},
    {breakfast:'eggsToast', lunch:'chickenRice', pre:'wheyOat', dinner:'salmonPotato'},
    {breakfast:'skyrBowl', lunch:'beefBuckwheat', pre:'bananaRice', dinner:'chickenBeet'},
    {breakfast:'twarozek', lunch:'beefBuckwheat', pre:'wheyOat', dinner:'chickenBeet'},
    {breakfast:'overnightOats', lunch:'beefBuckwheat', pre:'bananaRice', dinner:'prawnRice'},
    {breakfast:'shakshuka', lunch:'roastChicken', snack:'skyrChoc', dinner:'mackerelPotato'}
  ],
  B:[
    {breakfast:'skyrBowl', lunch:'turkeyChili', pre:'bananaRice', dinner:'chickenBeet'},
    {breakfast:'overnightOats', lunch:'turkeyChili', pre:'cottageRice', dinner:'chickenBeet'},
    {breakfast:'eggsToast', lunch:'turkeyChili', pre:'wheyOat', dinner:'codRice'},
    {breakfast:'skyrBowl', lunch:'lentilCurry', pre:'bananaRice', dinner:'meatballPasta'},
    {breakfast:'twarozek', lunch:'lentilCurry', pre:'wheyOat', dinner:'meatballPasta'},
    {breakfast:'overnightOats', lunch:'lentilCurry', pre:'bananaRice', dinner:'prawnRice'},
    {breakfast:'shakshuka', lunch:'roastChicken', snack:'skyrChoc', dinner:'salmonPotato'}
  ]
};
