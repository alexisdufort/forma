/* Forma: supplements, blood tests and health checks.
   Ranges are common adult male lab ranges. The range printed on your own result always wins. */
const SUPPS = [
  {id:'creatine', when:'am', v:'Keep', n:'Creatine monohydrate', dose:'5 g', pl:'Kreatyna monohydrat',
   how:'Every day, rest days too. Timing does not matter.', d:'The best-proven supplement for strength and muscle. It can nudge creatinine up on a blood test without harming healthy kidneys, so tell the doctor you take it.'},
  {id:'vitd', when:'am', v:'Keep', n:'Vitamin D3', dose:'2,000 IU', pl:'Witamina D3',
   how:'With breakfast, October to April. All year if your level is under 30 ng/mL.', d:'Polish guidelines give adults 1,000 to 2,000 IU a day when they get too little sun. If you also take a multivitamin, subtract what it contains.'},
  {id:'omega', when:'am', v:'Keep', n:'Omega-3', dose:'500 mg EPA + DHA', pl:'Omega-3',
   how:'On days without oily fish.', d:'Read the EPA + DHA line on the label, not "fish oil 1,000 mg". Stay at or under 1 g of EPA + DHA a day. Higher doses are linked to irregular heartbeat.'},
  {id:'psyllium', when:'mid', v:'Add', n:'Psyllium husk', dose:'5 g', pl:'Łuska babki jajowatej',
   how:'In 300 ml of water before lunch. Go to 10 g after two weeks.', d:'Gluten-free diets are often low in fibre. In 28 trials, about 10 g a day lowered LDL cholesterol by 0.33 mmol/L (13 mg/dL). Keep it 2 hours away from medicine.'},
  {id:'whey', when:'food', v:'Keep', n:'Whey isolate', dose:'30 g', pl:'Izolat białka (WPI)',
   how:'Only when a recipe asks for it, about 4 times a week.', d:'Isolate has almost no lactose, concentrate (WPC) has more. Look for "bez glutenu" on the label.'},
  {id:'magnesium', when:'pm', v:'Change', n:'Magnesium', dose:'200 mg', pl:'Magnez (cytrynian lub diglicynian)',
   how:'With dinner. Buy one without vitamin B6.', d:'The European limit for magnesium from supplements is 250 mg a day. Count the elemental magnesium, not the weight of the salt.'},
  {id:'multi', when:'opt', v:'Optional', n:'Multivitamin', dose:'100% of daily values at most', pl:'Multiwitamina',
   how:'You can stop it. Your food covers this.', d:'If you keep it, add up vitamin B6 across all your products. The European safe limit is 12 mg a day. High doses for months can damage nerves.'},
  {id:'citrulline', when:'opt', v:'Optional', n:'Citrulline malate', dose:'6 to 8 g', pl:'Jabłczan cytruliny',
   how:'40 minutes before training, if you miss your pre-workout.', d:'Stimulant-free, so it is safe for late sessions. The effect is small.'}
];
const SKIP = [
  ['Pre-workout with caffeine','A typical dose needs about 13 hours before bed, so it rules out evening sessions.'],
  ['Fat burners','Mostly caffeine at a high price. Some have been found contaminated.'],
  ['BCAA and EAA','You already eat plenty of complete protein.'],
  ['Testosterone boosters and ZMA','They do not raise testosterone in healthy, well-fed men.'],
  ['Ashwagandha','Linked to rare cases of liver injury.'],
  ['High-dose vitamin C and E','Large doses may blunt your response to training.'],
  ['SARMs, clenbuterol, DNP','Real risk to your heart, liver and hormones. DNP kills.']
];

/* free = in the basic Moje Zdrowie package, ask = in its extended package */
const BLOOD = [
  {g:'Heart', id:'ldl', n:'LDL cholesterol', pl:'Cholesterol LDL', u:'mg/dL', hi:115, free:1, d:'Too high: more oats, beans and psyllium, less fatty meat. Above 190, see a doctor.'},
  {g:'Heart', id:'hdl', n:'HDL cholesterol', pl:'Cholesterol HDL', u:'mg/dL', lo:40, free:1, d:'Cardio and oily fish help a little.'},
  {g:'Heart', id:'tg', n:'Triglycerides', pl:'Trójglicerydy', u:'mg/dL', hi:150, free:1, d:'Usually falls while you lose fat. Test fasting.'},
  {g:'Heart', id:'lpa', n:'Lipoprotein(a)', pl:'Lipoproteina(a)', u:'nmol/L', hi:75, ask:1, once:1, d:'Inherited heart risk, so test it once in your life. Under 75 is low, above 125 is high. If high, keep LDL lower and tell your family.'},
  {g:'Metabolism', id:'glu', n:'Fasting glucose', pl:'Glukoza na czczo', u:'mg/dL', lo:70, hi:99, free:1, d:'100 to 125 is prediabetes range. Repeat it.'},
  {g:'Metabolism', id:'a1c', n:'HbA1c', pl:'Hemoglobina glikowana', u:'%', hi:5.6, d:'Your average glucose over 3 months.'},
  {g:'Metabolism', id:'tsh', n:'TSH, thyroid', pl:'TSH', u:'mIU/L', lo:.4, hi:4, free:1, d:'Long dieting can shift it slightly. Biotin supplements distort this test.'},
  {g:'Kidney and liver', id:'egfr', n:'eGFR from creatinine', pl:'Kreatynina z eGFR', u:'ml/min', lo:60, free:1, d:'Muscle and creatine make this look worse than it is. If it is low, ask for cystatin C (cystatyna C).'},
  {g:'Kidney and liver', id:'alt', n:'ALT', pl:'ALAT', u:'U/L', hi:41, ask:1, d:'Rises for at least 7 days after heavy lifting. Always read it together with GGT.'},
  {g:'Kidney and liver', id:'ast', n:'AST', pl:'AspAT', u:'U/L', hi:40, ask:1, d:'Also released by trained muscle.'},
  {g:'Kidney and liver', id:'ggt', n:'GGT', pl:'GGTP', u:'U/L', hi:60, ask:1, d:'Does not come from muscle. If GGT is normal, a high ALT is probably your training.'},
  {g:'Blood and nutrients', id:'hb', n:'Haemoglobin', pl:'Hemoglobina (morfologia)', u:'g/dL', lo:13.5, hi:17.5, free:1, d:'Part of the full blood count.'},
  {g:'Blood and nutrients', id:'fer', n:'Ferritin', pl:'Ferrytyna', u:'ng/mL', lo:30, hi:300, d:'Iron stores. Low values explain tiredness and poor gym sessions.'},
  {g:'Blood and nutrients', id:'vitd', n:'Vitamin D', pl:'Witamina D 25(OH)D', u:'ng/mL', lo:30, hi:50, d:'Sets your dose. Under 20 is a deficiency and needs a doctor\'s dose.'},
  {g:'Blood and nutrients', id:'b12', n:'Vitamin B12', pl:'Witamina B12', u:'pg/mL', lo:300, hi:900, d:'Can be low with coeliac disease.'},
  {g:'Hormones and other', id:'tes', n:'Total testosterone', pl:'Testosteron całkowity', u:'ng/dL', lo:300, hi:1000, d:'Test before 10:00, fasting. A big drop at the end of the cut means you ate too little for too long.'},
  {g:'Hormones and other', id:'crp', n:'hs-CRP', pl:'CRP wysokiej czułości', u:'mg/L', hi:3, d:'Inflammation. Do not test it when you are ill.'},
  {g:'Hormones and other', id:'ttg', n:'Coeliac screen', pl:'tTG-IgA i IgA całkowite', u:'U/mL', hi:10, once:1, d:'Only reliable while you eat gluten. Cut-offs differ by lab.'}
];
const BLOOD_PREP = ['Go before 10:00, after 10 to 12 hours without food. Water is fine.','No hard training for at least 3 days, and ideally a week. That is why the first test comes before your first workout, and the others in or right after light weeks.','No alcohol for 3 days.','Stop any product with biotin 3 days before.','If you are ill, move the test by 2 weeks.'];
/* late: the first test was missed, so it moves to the Friday of the first light week */
const inWeek = (S,id,n) => addDays(S.start,(roadmap(S.route).find(x=>x.id===id).from-1)*7+n);
const bloodDays = (S,late) => [
  {d:late?inWeek(S,'light1',4):S.start, n:'Baseline', s:late?'Your first light week, so the results are clean. Take the full list.':'In the morning, before your first workout. Take the full list. If you miss it, the app moves it to your first light week.'},
  {d:inWeek(S,'light2',4), n:'End of fat loss', s:'Lipids, blood count, ferritin, testosterone, TSH, vitamin D.'},
  {d:inWeek(S,'light4',7), n:'Final check', s:'Anything that was off before, plus lipids and liver.'}
];

const CHECKS = [
  {id:'moje', n:'Moje Zdrowie health check', when:'Now, free', ic:'steth', d:'A free NFZ check, once every 5 years from age 20 to 49. Open mojeIKP, go to "Profilaktyka" and fill in the questionnaire. You need NFZ insurance and a registered clinic (POZ), which should send the referral within 30 days. Ask for lipoprotein(a) and liver tests: they are in the extended package.'},
  {id:'fam', n:'Ask your parents', when:'This week', ic:'home', d:'Any heart attack or stroke before 55 in men or 65 in women? High cholesterol, diabetes or bowel cancer? This changes your risk more than any supplement. Tell your doctor.'},
  {id:'bp7', n:'Blood pressure week', when:'Week 1', ic:'pulse', d:'Heavy lifters often run high without feeling it. Take 2 readings in the morning and 2 in the evening for 7 days, seated, after 5 minutes of rest. Ignore day one. Use an upper-arm monitor.'},
  {id:'dxa', n:'DXA scan', when:'Week 1 and 12, optional', ic:'ruler', d:'The most practical way to check your body fat guess. One scan can still be a few points off, so compare two: same clinic, same time of day, fasted.'},
  {id:'tes', n:'Testicle self-check', when:'Every month', ic:'cal', rep:30, d:'After a warm shower. See a doctor within days if you find a lump, swelling or heaviness. This cancer mostly affects men between 20 and 40 and is very curable when found early.'},
  {id:'dent', n:'Dentist', when:'Every 6 to 12 months', ic:'tooth', rep:300, d:'Check-up and cleaning.'},
  {id:'vac', n:'Vaccines', when:'Check your card', ic:'tube', d:'Tetanus, diphtheria and whooping cough booster every 10 years. Flu every autumn. Tick-borne encephalitis (KZM) if you walk in forests, which your step goal makes more likely.'},
  {id:'skin', n:'Skin check', when:'Once a year', ic:'cam', rep:365, d:'Photograph your moles. See a dermatologist if one changes in shape, colour or size.'}
];

const FLAGS = [
  {t:'Call 112', c:'red', l:['Chest pain or pressure, or fainting during effort','The worst headache of your life, sudden and during a lift','Sudden weakness, a drooping face or trouble speaking']},
  {t:'See a doctor today', c:'orange', l:['Dark, cola-coloured urine with severe muscle pain','One calf swollen, warm and painful','Heartbeat that races or skips and makes you dizzy','Blood pressure of 180/110 or higher, twice in a row']},
  {t:'Stop the diet and book a visit', c:'yellow', l:['No sex drive or morning erections for 2 weeks','Resting heart rate 7 or more above normal for a week','Low mood, or thoughts about food that run your day','Binge eating, or fear of eating the planned amount']}
];

const EVENING = ['After your last set, walk easily for 4 minutes and breathe slowly.','Take a warm shower. At home, keep the lights low.','Eat dinner within 45 minutes. Carbs and lean protein, little fat.','Take magnesium with dinner. No alcohol.','Bedroom at 17 to 19°C, dark, with the phone out of reach.','Wake within an hour of the same time every day, weekends included.'];

const EATOUT = [
  {t:'Order this', c:'food', l:['Grilled meat or fish, potatoes and "surówka" (raw salad)','Steak with a baked potato','Sushi or sashimi. Bring or ask for tamari','Indian tikka or dal with rice','Georgian or Turkish grill plate without bread','Vietnamese rice bowl with grilled chicken']},
  {t:'Contains gluten', c:'train', l:['Pierogi, kopytka and breaded schnitzel (schabowy)','Żurek, and soups or sauces thickened with flour','Soy sauce, seitan and ramen','Beer, unless the label says gluten-free']},
  {t:'Quick picks in any shop', c:'move', l:['Lactose-free skyr, plain or drinkable','Boiled eggs, tuna in water, smoked mackerel','Bananas, apples, rice cakes, ready-made salad','Roast chicken with the skin off','Lactose-free cottage cheese (serek wiejski)']},
  {t:'Travel bag', c:'rest', l:['Whey isolate in single bags, plus a shaker','Gluten-free oats, rice cakes and nuts','Resistance band with a door anchor','Creatine, vitamin D and magnesium for the trip','Eye mask and earplugs']},
  {t:'Jet lag, 5 or more time zones', c:'supp', l:['Eat and sleep on local time from the first day','Get daylight in the morning when you flew west to east','Melatonin 0.5 to 3 mg at local bedtime for up to 4 nights','First session: express, no maximum effort']}
];
