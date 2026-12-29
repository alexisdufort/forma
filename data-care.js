/* Forma: skin care and grooming. This is only the starting point: in the app every step, task, time and product can be changed or switched off. */
const CARE_START = {
  start:null,
  pro:{age:30, skin:'', sens:'', goal:'Natural, luminous, smooth and healthy skin', goal2:'Long-term anti-ageing prevention', more:['dc','te','hy','br'], finish:'Natural satin glow, subtle glass skin', level:'Moderate'},
  rem:{on:1, day:6, week:'18:00', month:'18:00', adapt:1, after:1, sunEvery:120}, // day 6 = Sunday
  quiet:{on:1, from:'22:30', to:'07:00'},
  eye:{caf:1, eye:1, cool:0},
  check:'week', cur:'PLN', rate:4.44, low:7
};
const CARE_PRO = { // what you can choose from in your profile
  skin:['Dry','Normal','Combination','Oily'], sens:['Not sensitive','A little sensitive','Very sensitive'],
  finish:[['Natural satin glow, subtle glass skin','Natural satin glow'],['Matte','Matte'],['Dewy','Dewy'],['No preference','No preference']], level:['Simple','Moderate','Advanced'],
  more:[['dc','Dark circles under the eyes'],['te','Skin texture'],['hy','Hydration'],['br','Even, bright skin'],['bo','Breakouts'],['re','Redness'],['oi','Oily skin'],['pu','Puffy eyes']]
};
/* What a reminder says */
const CARE_SAY = {am:'Morning skincare and grooming', pm:'Evening skincare and grooming', week:'Weekly grooming', month:'Monthly review', after:'After your workout', sun:'Sunscreen again'};

/* w = where, u = how much, h = how. short: also in the short evening. eye: belongs to under-eye care */
const CARE_ROUTINES = {
  am:{n:'Morning', p:'amset', min:5, fol:'wake', off:30, at:'08:00', steps:[
    {id:'rinse', n:'Rinse your face', s:'Lukewarm water, no cleanser', p:'rinse', w:'Whole face', h:'Lukewarm, not hot. Pat dry and leave the skin a little damp.'},
    {id:'cool', n:'Cool compress', s:'Under the eyes, 5 to 10 minutes', p:'cool', opt:1, eye:'cool', w:'Closed eyes', h:'A clean cloth with cool water. Never put ice straight on the skin.'},
    {id:'caf', n:'Caffeine serum', s:'Under the eyes, a small amount', p:'serum', prod:'caffeine', opt:1, eye:'caf', w:'Under-eye area', u:'One drop for each eye', h:'Pat it in with your ring finger and keep it out of the eyes. Straight from the fridge it works best against puffiness.'},
    {id:'cream', n:'Moisturiser', s:'Face, neck and around the eyes', p:'cream', prod:'fluide', w:'Face, neck and around the eyes', u:'The size of a hazelnut', h:'Spread it on slightly damp skin and give it a minute or two before the sunscreen.'},
    {id:'spf', n:'Sunscreen SPF 50+', s:'Face, neck and ears', p:'spf', prod:'spf', w:'Face, neck and ears', u:'Half a teaspoon, about two finger lengths', h:'The last step, 15 to 30 minutes before you go out. With less than this, you get much less protection than the label says.'},
    {id:'lip', n:'Lip balm', s:'', p:'balm', opt:1, w:'Lips', h:'Any plain moisturising balm. Outdoors, one with SPF 30.'}]},
  pm:{n:'Evening', p:'pmset', min:5, fol:'bed', off:105, at:'22:00', steps:[
    {id:'oil', n:'Cleansing oil', s:'Takes off water-resistant sunscreen', p:'shampoo', opt:1, on:0, w:'Face and neck, dry skin', u:'One pump', h:'Massage it onto dry skin, add a little water, rinse, then use your cleanser. In a study with 20 people, oil left 6% of the sunscreen on the skin and a foaming cleanser 37%.'},
    {id:'wash', n:'Cleanse', s:'Takes off sunscreen, sweat and dirt', p:'cleanser', prod:'cleanser', short:1, w:'Face and neck', u:'One pump', h:'Massage it onto wet skin, rinse with lukewarm water and pat dry. If your sunscreen feels sticky afterwards, wash twice or switch on the cleansing oil step.'},
    {id:'cream', n:'Moisturiser', s:'Face and neck', p:'cream', prod:'fluide', short:1, w:'Face and neck', u:'The size of a hazelnut', h:'Within a few minutes, while the skin is still slightly damp.'},
    {id:'eye', n:'Around the eyes', s:'A thin layer of the same moisturiser', p:'eye', prod:'fluide', part:.1, eye:'eye', w:'Eye contour', u:'What is left on your fingertip', h:'Pat it along the bone, not on the lids.'},
    {id:'lip', n:'Lip balm', s:'', p:'balm', w:'Lips', h:'A slightly thicker layer for the night.'},
    {id:'hand', n:'Hand cream', s:'If your hands feel dry', p:'hand', opt:1, w:'Hands and nails', h:'Best right after washing your hands, during the day too.'}]}
};
const AFTER = [['shower','Shower'],['face','Wash your face','After heavy sweat with a little cleanser'],['wear','Put on clean clothes'],['cream','Moisturiser','If the skin feels dry'],['sun','Sunscreen again','Only if you are going outside']];

/* f how often: d1 every day, d2 and d3 every 2 or 3 days, w1 and w2 weeks, m1 and m3 months. opt = never counts against you. by = a routine step that already covers it */
const TASKS = [
  {id:'teeth1', n:'Brush your teeth', s:'2 minutes', f:'d1', slot:'am', p:'tooth'},
  {id:'deo', n:'Deodorant', f:'d1', slot:'am', p:'deo'},
  {id:'comb', n:'Brush or detangle your hair', f:'d1', slot:'am', p:'comb'},
  {id:'style', n:'Style your hair', f:'d1', slot:'am', p:'comb'},
  {id:'beard', n:'Tidy your beard', s:'If it needs it', f:'d1', slot:'am', opt:1, p:'razor'},
  {id:'shower', n:'Shower and body care', f:'d1', slot:'pm', p:'shower'},
  {id:'teeth2', n:'Brush your teeth', s:'2 minutes, the last thing you do', f:'d1', slot:'pm', p:'tooth'},
  {id:'floss', n:'Floss', s:'Before you brush', f:'d1', slot:'pm', p:'tooth'},
  {id:'lips', n:'Lip care', f:'d1', slot:'pm', by:['am.lip','pm.lip'], p:'balm'},
  {id:'hands', n:'Hand hydration', f:'d1', slot:'pm', by:['pm.hand'], p:'hand'},
  {id:'shave', n:'Shave or trim your beard', f:'d3', slot:'am', p:'razor'},
  {id:'hair', n:'Wash your hair', s:'As often as your scalp needs', f:'d2', slot:'pm', p:'shampoo'},
  {id:'towel', n:'Fresh face towel', f:'d3', slot:'pm', p:'towel'},
  {id:'body', n:'Body moisturiser', s:'If your skin feels dry', f:'d2', slot:'pm', opt:1, p:'cream'},
  {id:'nails', n:'Fingernails', s:'Trim and file', f:'w1', p:'clipper'},
  {id:'brows', n:'Eyebrows', s:'A quick tidy', f:'w1', p:'tweezers'},
  {id:'nose', n:'Nose and ear hair', s:'Trim, do not pluck', f:'w1', p:'scissors'},
  {id:'tools', n:'Clean your grooming tools', s:'Nail tools with alcohol', f:'w1', p:'razor'},
  {id:'pillow', n:'Fresh pillowcase', f:'w1', p:'towel'},
  {id:'mask', n:'Hair mask or conditioner', f:'w1', p:'shampoo'},
  {id:'trim', n:'Body grooming', s:'If you want to', f:'w1', opt:1, p:'razor'},
  {id:'toes', n:'Toenails', s:'Straight across', f:'w2', wait:7, p:'clipper'},
  {id:'brows2', n:'Shape your eyebrows', f:'w2', wait:7, p:'tweezers'},
  {id:'blade', n:'Check your razor blade', s:'New one after 5 to 7 shaves', f:'w2', wait:7, p:'razor'},
  {id:'scalp', n:'Look at your hair and scalp', s:'Flakes, itching, thinning', f:'w2', wait:7, p:'comb'},
  {id:'cut', n:'Haircut, or book one', f:'m1', p:'scissors'},
  {id:'prog', n:'Look at your skin progress', f:'m1', p:'mirror', go:'care|progress'},
  {id:'photo', n:'Take your four photos', s:'Same light, same distance', f:'m1', p:'photo', go:'sheet|cphotos'},
  {id:'stock', n:'Go through your products', f:'m1', p:'cream', go:'care|products'},
  {id:'dates', n:'Check the expiry dates', f:'m1', p:'cleanser', go:'care|products'},
  {id:'habits', n:'Look back at your habits', s:'Switch off what you never do', f:'m1', p:'review', go:'care|routines'},
  {id:'brush', n:'New toothbrush or brush head', f:'m3', p:'tooth'},
  {id:'full', n:'Review the whole routine', f:'m3', p:'review', go:'care|routines'},
  {id:'goals', n:'Look at your long-term goals', f:'m3', p:'mirror', go:'sheet|cpro'}
];
const FREQ = [['d1','Every day'],['d2','Every 2 days'],['d3','Every 3 days'],['w1','Every week'],['w2','Every 2 weeks'],['m1','Every month'],['m3','Every 3 months']];

/* Scores from 1 to 10. a and b are the two ends, up = 1 when a high number is good */
const SKIN = [
  {id:'hy', n:'Hydration', a:'Dry', b:'Hydrated', up:1}, {id:'oi', n:'Oiliness', a:'Matte', b:'Oily', up:-1}, {id:'re', n:'Redness', a:'None', b:'Strong', up:-1},
  {id:'te', n:'Skin texture', a:'Rough', b:'Smooth', up:1}, {id:'br', n:'Brightness', a:'Dull', b:'Bright', up:1}, {id:'dc', n:'Dark circles', a:'Faint', b:'Dark', up:-1},
  {id:'pu', n:'Puffiness', a:'None', b:'Strong', up:-1}, {id:'bo', n:'Breakouts', a:'None', b:'Many', up:-1}, {id:'ir', n:'Irritation', a:'None', b:'Strong', up:-1},
  {id:'ov', n:'Overall, how happy are you with your skin?', short:'Overall', a:'Not at all', b:'Very', up:1}];
const EYES = [
  {id:'dc', n:'Dark circles', a:'Faint', b:'Dark', up:-1}, {id:'pu', n:'Puffiness this morning', short:'Puffiness', a:'None', b:'Strong', up:-1}, {id:'ed', n:'Dryness under the eyes', short:'Dryness', a:'None', b:'Strong', up:-1},
  {id:'ei', n:'Irritation under the eyes', short:'Irritation', a:'None', b:'Strong', up:-1}, {id:'eh', n:'Hydration under the eyes', short:'Hydration', a:'Dry', b:'Hydrated', up:1}, {id:'sq', n:'How well did you sleep?', short:'Sleep quality', a:'Badly', b:'Very well', up:1}];
const HABITS = [
  {id:'wt', n:'Water', u:'litres', st:.25, max:8}, {id:'al', n:'Alcohol', u:'drinks', st:1, max:20}, {id:'ss', n:'Stress', u:'from 1 to 10', st:1, max:10}, {id:'ou', n:'Time outside', u:'hours', st:.5, max:16}];
const SHOTS = [
  {id:'front', n:'Front', s:'Look straight ahead. Eyes on the line, chin level.'},
  {id:'left', n:'Left side', s:'Turn your head to the right until you see one eye only. Chin level.'},
  {id:'right', n:'Right side', s:'Turn your head to the left until you see one eye only. Chin level.'},
  {id:'eyes', n:'Under the eyes', s:'Come closer until your eyes fill the frame. Look slightly up.'}];
const SHOT_TIPS = ['Morning, before any product','Same place, facing a window, no flash','Phone at eye level, an arm\'s length away','Relaxed face, hair off your forehead'];
const CATS = {cleanser:['Cleanser','cleanser'],serum:['Serum','serum'],moist:['Moisturiser','cream'],spf:['Sunscreen','spf'],eye:['Eye care','eye'],lip:['Lip care','balm'],hand:['Hands','hand'],body:['Body','cream'],hair:['Hair','shampoo'],shave:['Shaving','razor'],teeth:['Teeth','tooth'],tool:['Tools','clipper'],other:['Other','cream']};
/* slot and days: how it starts. most = days a week that are plenty. not = never on the same evening. The numbers come from the studies and guidelines in CARE_WHY.
   Two evenings a week and four weeks between two new ones are Forma's own careful choice: there is no official number */
const ACTIVES = [
  {id:'retinal', n:'Retinal', short:'Evening. For texture and fine lines', use:'A pea-sized amount on dry skin, away from the eyes', slot:'pm', days:[0,3], most:4, dose:'0.05%', eg:'0.05%', wait:'12 to 18 weeks', not:['exf','aze'],
   d:'A form of vitamin A. In a trial with 125 people, wrinkles became smoother than with the same cream without it. Many other studies are small.', src:'https://pubmed.ncbi.nlm.nih.gov/9843009/',
   care:['Dryness and peeling are common at first. Moisturiser before and after helps.','Your skin burns more easily in the sun, so sunscreen every morning.','Never on the same evening as acids.','Not during pregnancy.']},
  {id:'vitc', n:'Vitamin C', short:'Morning. For smoother, more even skin', use:'A few drops before the moisturiser', slot:'am', days:[0,2,4], most:7, dose:'10%', eg:'10%', wait:'12 weeks', not:[],
   d:'Seven small trials with 139 people found smoother and more even skin. It does not replace sunscreen.', src:'https://pubmed.ncbi.nlm.nih.gov/37128827/',
   care:['It can itch or turn the skin red.','Keep it for the morning and retinal or acids for the evening.','A serum that has turned brown is no longer good.']},
  {id:'niac', n:'Niacinamide', short:'Morning or evening. For fine lines and spots', use:'A few drops before the moisturiser', slot:'am', days:[0,1,2,3,4,5,6], most:7, dose:'5% at most', eg:'5%', wait:'12 weeks', not:[],
   d:'Vitamin B3. It is mild and goes with everything else. The study behind it was small and run by a company.', src:'https://pubmed.ncbi.nlm.nih.gov/16029679/',
   care:['Itching or redness is rare.','Your moisturiser may already contain it. Look at the label.']},
  {id:'aze', n:'Azelaic acid', short:'Evening. For spots, redness and dark marks', use:'A thin layer before the moisturiser', slot:'pm', days:[1,4], most:7, dose:'10%', eg:'10%', wait:'12 weeks', not:['retinal','exf'],
   d:'Good evidence for acne, rosacea and dark patches. Nobody has tested it against ageing.', src:'https://pubmed.ncbi.nlm.nih.gov/37550898/',
   care:['It can burn a little and turn the skin red in the first weeks.','Not on the same evening as acids or retinal.']},
  {id:'ha', n:'Hyaluronic acid', short:'Morning or evening. For hydration', use:'On damp skin, before the moisturiser', slot:'pm', days:[0,1,2,3,4,5,6], most:7, dose:'0.1%', eg:'0.1%', wait:'4 to 8 weeks', not:[],
   d:'It holds water in the skin. In 76 women it made the skin around the eyes better hydrated. Your cleanser already contains some.', src:'https://pubmed.ncbi.nlm.nih.gov/22052267/',
   care:['Side effects are rare.','Put your moisturiser on top.']},
  {id:'exf', n:'Chemical exfoliation', short:'Evening. Acids that loosen dead skin', use:'A thin layer on dry skin', slot:'pm', days:[5], most:2, dose:'AHA 10% or BHA 2% at most', eg:'8% glycolic acid', wait:'3 months', not:['retinal','aze'],
   d:'AHA is glycolic or lactic acid, BHA is salicylic acid. An 8% AHA cream improved sun-damaged skin a little in 74 women. BHA helps against spots.', src:'https://pubmed.ncbi.nlm.nih.gov/8651713/',
   care:['Once a week is enough to begin with. One kind only, not both.','With AHA your skin burns more easily, up to a week after you stop.','Never on the same evening as retinal.']}
];
/* The products you named. price is what Polish shops asked in December 2026. What you change in the app wins */
const CARE_GOODS = {
  caffeine:{n:'Caffeine Solution 5% + EGCG', brand:'The Ordinary', cat:'eye', size:30, unit:'ml', per:.08, use:['am'], freq:'Every day, optional', act:'Caffeine 5%, EGCG from green tea', why:'Puffy under-eyes', how:'One drop for each eye, before the moisturiser. Keep it in the fridge: the cold probably does most of the work.', pao:6, usual:'40 to 44 zł'},
  fluide:{n:'Toleriane Dermallergo Fluide', brand:'La Roche-Posay', cat:'moist', size:40, unit:'ml', per:.7, use:['am','pm'], freq:'Twice a day', act:'Neurosensine, Sphingobioma, glycerin', why:'Sensitive skin, hydration', how:'A hazelnut-sized amount on face and neck. No perfume, no alcohol.', note:'Polish shops seem to be running out of the Fluide. The closest one is the Toleriane Dermallergo Krem, 40 ml, 80 to 90 zł. It may also go around the eyes.', pao:6, usual:'79 to 95 zł'},
  spf:{n:'Anthelios UVMune 400 SPF 50+', brand:'La Roche-Posay', cat:'spf', size:50, unit:'ml', per:2.5, use:['am'], freq:'Every day', act:'Mexoryl 400 and other UV filters', why:'Protection from UVA and UVB', how:'Half a teaspoon for face, neck and ears, 15 to 30 minutes before you go out. Keep it out of the eyes.', note:'If it stings or your skin is dry, try the hydrating cream version. It has no perfume and is tested for sensitive eyes.', pao:12, usual:'60 to 79 zł'},
  cleanser:{n:'Hydrating Cleanser', brand:'CeraVe', cat:'cleanser', size:236, unit:'ml', per:2.5, use:['pm'], freq:'Every day', act:'Ceramides, hyaluronic acid, glycerin', why:'Normal to dry skin', how:'Wet your skin, massage it in, rinse with lukewarm water. No perfume. In Polish: Nawilżająca Emulsja do Mycia.', pao:12, usual:'43 to 44 zł'}
};
const EYE_FACTS = ['Dark circles come from pigment, thin skin and shadows. They often run in the family.','Sleep: the studies disagree. In one, ten people looked darker and puffier after a night without sleep. In a bigger one, nothing could be measured.','A cold, wet cloth for a few minutes takes swelling down for a while.','Caffeine: in 34 people, a gel with it beat the same gel without it in only 8.','Swelling that stays for more than two days belongs in front of an eye doctor.'];
const SUN_FACTS = ['A new layer every two hours, and right after swimming or heavy sweating.','The World Health Organization advises protection from a UV index of 3. The weather app shows it.','Indoors, the morning layer lasts: in 20 office workers, 72% was still there after 8 hours.'];
const SENSE = ['Irritable','Stinging','Burning','Hot','Tight','Itching','Painful','Uncomfortable','Flushing','Red']; // the Sensitive Scale-10: each from 0 to 10, over the last three days
const senseOf = n => n>13?'Very sensitive':n>5?'A little sensitive':'Not sensitive';
const FIND = {
  skin:['Wash your face and pat it dry. Put nothing on.','Wait 30 minutes.','Press a thin paper tissue on your forehead, nose, chin and cheeks, and look at it against the light.'],
  types:[['Dry','No oil anywhere, and the skin feels tight'],['Normal','No oil, and the skin feels comfortable'],['Combination','Oil on some places only'],['Oily','Oil everywhere']]
};
const CARE_WHY = [
  ['Sunscreen every day','903 adults, 4.5 years: 24% less skin ageing','https://pubmed.ncbi.nlm.nih.gov/23732711/'],['How much sunscreen','Polish Dermatological Society','https://termedia.pl/Photoprotection-Recommendations-of-the-Polish-Dermatological-Society-Part-2-Sunscreen-use,56,32151,1,1.html'],
  ['How much moisturiser','9 in 10 Europeans use up to 1.5 g a day','https://pmc.ncbi.nlm.nih.gov/articles/PMC7357171/table/kfaa048-T1'],['Every two hours outside','American Academy of Dermatology','https://www.aad.org/public/everyday-care/sun-protection/shade-clothing-sunscreen/how-to-apply-sunscreen'],['Indoors one layer lasts','20 office workers, a small study','https://pubmed.ncbi.nlm.nih.gov/30273065/'],
  ['Testing a new product','American Academy of Dermatology','https://www.aad.org/public/everyday-care/skin-care-secrets/prevent-skin-problems/test-skin-care-products'],['Caffeine under the eyes','34 people, weak','https://www.japsonline.com/admin/php/uploads/20_pdf.pdf'],
  ['What causes dark circles','A review of the causes','https://pubmed.ncbi.nlm.nih.gov/19469797/'],['How sensitive is your skin?','The Sensitive Scale, tested with 160 women','https://pmc.ncbi.nlm.nih.gov/articles/PMC9309873/'],
  ['Removing sunscreen','20 people: oil left 6%, a foaming cleanser 37%','https://pubmed.ncbi.nlm.nih.gov/31157512/'],['Sleep and skin','Small studies: drier, duller skin after short nights','https://pubmed.ncbi.nlm.nih.gov/34971928/'],
  ['Stress and spots','Small studies agree','https://pubmed.ncbi.nlm.nih.gov/12873885/'],['Water, alcohol, exercise','Weak evidence so far','https://pubmed.ncbi.nlm.nih.gov/29392767/'],
  ['Toothbrush and brushing','American Dental Association','https://www.ada.org/resources/ada-library/oral-health-topics/toothbrushes'],['Shaving','American Academy of Dermatology','https://www.aad.org/public/everyday-care/skin-care-basics/hair/how-to-shave']];
const CARE_READ = {
  use:['How much to use',()=>flush(fact('Cleanser','One pump')+fact('Caffeine serum','1 drop for each eye')+fact('Moisturiser','A hazelnut')+fact('Sunscreen','Half a teaspoon'))+card(list(['Sunscreen is the one where people use too little. Half a teaspoon is for face, neck and ears together.','With this amount, a 50 ml sunscreen lasts about 20 days, and 40 ml of moisturiser about four weeks.','Put sunscreen on 15 to 30 minutes before you go out.','Lips outdoors: a balm with SPF 30.']))],
  irr:['When your skin is irritated',()=>card(steps(['Stop everything except water, your moisturiser and sunscreen.','Wait until it is calm. That usually takes a few days.','Start again with one product, on fewer days.']))+`<h2>Before you try something new</h2>`+card(list(['Put a coin-sized spot on the inside of your elbow, twice a day, for 7 to 10 days.','Nothing happened? Then use it on your face.','One new product at a time, so you know which one it was.']))],
  doc:['When to see a doctor',()=>`<h2><span>${tag('Call 112','bad')}</span></h2>${card(list(['Swollen lips, tongue or throat, or trouble breathing after a new product']))}<h2><span>${tag('See a doctor','warn')}</span></h2>${card(list(['A rash that stays, comes back or is severe','Blisters, strong pain or pus','Swelling around the eyes for more than two days','A mole that changes in shape, colour or size']))}<h2><span>${tag('Ask a pharmacist','info')}</span></h2>${card(list(['A mild rash or itching that bothers you','Which products go together']))}`],
  why:['The studies behind it',()=>clear(CARE_WHY.map(([a,b,u])=>`<a class="row" href="${u}" target="_blank" rel="noopener"><span class="row-b"><b>${a}</b><small>${b}</small></span><span class="row-r">${go}</span></a>`).join(''))]
};
