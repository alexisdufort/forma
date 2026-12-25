/* Forma: training program, roadmap and coaching copy. */

/* m = muscle, lo-hi = rep range, r = rest in seconds after the set (or superset round),
   inc = smallest useful load jump in kg, iso = single-joint, kg:0 = bodyweight or band,
   st = trained in the stretched position, ea = load is per hand or per side, bw = your body weight is part of the load */
const EX = {
  // push
  inclineDB:   {n:'Incline dumbbell press', m:'Upper chest', lo:6,hi:10,r:120,inc:2,ea:1, st:1, cue:'Bench at 30°. Lower for 2 seconds into a deep stretch, elbows slightly tucked.', alt:['inclineSmith','inclineMachine']},
  inclineSmith:{n:'Incline Smith press', m:'Upper chest', lo:6,hi:10,r:120,inc:2.5, cue:'Bench at 30°. Touch the upper chest with control, no bounce.'},
  inclineMachine:{n:'Incline machine press', m:'Upper chest', lo:6,hi:10,r:120,inc:2.5, cue:'Seat so the handles line up with your upper chest.'},
  chestMachine:{n:'Machine chest press', m:'Chest', lo:8,hi:12,r:120,inc:2.5, st:1, cue:'Shoulder blades back and down. Pause for a second in the stretch.', alt:['flatDB','dip']},
  flatDB:      {n:'Flat dumbbell press', m:'Chest', lo:8,hi:12,r:120,inc:2,ea:1, st:1, cue:'Full stretch at the bottom. Stop just short of locking out.'},
  dip:         {n:'Weighted dip', m:'Lower chest, triceps', lo:6,hi:10,r:120,inc:2.5,bw:1, cue:'Lean forward a little. Go only as deep as your shoulders like. Log the added weight.'},
  bench:       {n:'Barbell bench press', m:'Chest', lo:6,hi:10,r:120,inc:2.5, cue:'Feet planted, shoulder blades pinned. Use the safety arms if you train alone.', alt:['chestMachine','flatDB']},
  shoulderPress:{n:'Seated shoulder press', m:'Front and side delts', lo:6,hi:10,r:120,inc:2,ea:1, cue:'Backrest one notch below vertical. Lower to ear level or below.', alt:['shoulderMachine']},
  shoulderMachine:{n:'Machine shoulder press', m:'Front and side delts', lo:6,hi:10,r:120,inc:2.5, cue:'Keep your lower back on the pad.'},
  cableLateral:{n:'Cable lateral raise', m:'Side delts', lo:12,hi:20,r:75,inc:1.25,iso:1,ea:1, st:1, cue:'Cable at wrist height, slightly behind you. Lead with the elbow.', alt:['dbLateral','machineLateral']},
  dbLateral:   {n:'Dumbbell lateral raise', m:'Side delts', lo:12,hi:20,r:75,inc:1,iso:1,ea:1, cue:'Lean forward slightly. Stop at shoulder height. No swing.', alt:['cableLateral','machineLateral']},
  machineLateral:{n:'Machine lateral raise', m:'Side delts', lo:12,hi:20,r:60,inc:2.5,iso:1, cue:'Push out, not up. Two seconds down.', alt:['dbLateral','cableLateral']},
  ohCable:     {n:'Overhead cable triceps extension', m:'Triceps, long head', lo:10,hi:15,r:75,inc:2.5,iso:1, st:1, cue:'Face away from the cable. Let your hands drop behind your head for a full stretch.', alt:['ohDB','pushdown']},
  ohDB:        {n:'Overhead dumbbell extension', m:'Triceps, long head', lo:10,hi:15,r:75,inc:2,iso:1, st:1, cue:'One dumbbell in both hands, elbows forward.'},
  pushdown:    {n:'Cable pushdown', m:'Triceps', lo:10,hi:15,r:60,inc:2.5,iso:1, cue:'Elbows stay at your sides. Lock out hard.', alt:['ohCable','ohDB']},
  pecDeck:     {n:'Pec deck', m:'Chest', lo:12,hi:15,r:60,inc:2.5,iso:1, st:1, cue:'Open wide, pause in the stretch, squeeze without shrugging.', alt:['cableFly']},
  cableFly:    {n:'Low-to-high cable fly', m:'Upper chest', lo:12,hi:15,r:60,inc:1.25,iso:1,ea:1, st:1, cue:'Hands travel from hip to eye level. Soft elbows.', alt:['pecDeck']},
  // pull
  pullup:      {n:'Weighted pull-up', m:'Lats', lo:6,hi:10,r:120,inc:2.5,bw:1, st:1, cue:'Dead hang at the bottom, chest to the bar. Log the added weight, 0 for bodyweight.', alt:['pulldown','neutralPulldown']},
  pulldown:    {n:'Lat pulldown', m:'Lats', lo:8,hi:12,r:120,inc:2.5, st:1, cue:'Let the bar pull your shoulders up, then drive your elbows down.'},
  neutralPulldown:{n:'Neutral-grip pulldown', m:'Lats', lo:8,hi:12,r:120,inc:2.5, st:1, cue:'Full stretch at the top. Pull to the collarbone.', alt:['pulldown','pullup']},
  chestRow:    {n:'Chest-supported row', m:'Mid back', lo:8,hi:12,r:120,inc:2.5, st:1, cue:'Let your shoulder blades spread at the bottom. Pull to the lower ribs.', alt:['cableRow','dbRow']},
  cableRow:    {n:'Seated cable row', m:'Mid back, lats', lo:8,hi:12,r:120,inc:2.5, st:1, cue:'Reach forward with a tall spine, then pull without leaning back.', alt:['chestRow','dbRow']},
  dbRow:       {n:'One-arm dumbbell row', m:'Lats, mid back', lo:8,hi:12,r:90,inc:2,ea:1, st:1, cue:'Pull the dumbbell to your hip. Slow stretch at the bottom.'},
  reverseFly:  {n:'Reverse pec deck', m:'Rear delts', lo:12,hi:20,r:75,inc:2.5,iso:1, cue:'Push the handles out wide. Do not squeeze the shoulder blades first.', alt:['cableReverseFly']},
  cableReverseFly:{n:'Cable reverse fly', m:'Rear delts', lo:12,hi:20,r:75,inc:1.25,iso:1,ea:1, st:1, cue:'Cross the cables. Straight arms, wide arc.', alt:['reverseFly']},
  inclineCurl: {n:'Incline dumbbell curl', m:'Biceps', lo:8,hi:12,r:75,inc:1,iso:1,ea:1, st:1, cue:'Bench at 50°, arms hanging behind your body. No elbow swing.', alt:['cableCurl']},
  cableCurl:   {n:'Cable curl, arm behind body', m:'Biceps', lo:8,hi:12,r:75,inc:1.25,iso:1,ea:1, st:1, cue:'Step forward from the cable so the arm starts behind you.', alt:['inclineCurl']},
  preacher:    {n:'Preacher curl', m:'Biceps', lo:8,hi:12,r:75,inc:2.5,iso:1, st:1, cue:'Almost straight at the bottom, slow on the way down.', alt:['inclineCurl','cableCurl']},
  hammer:      {n:'Hammer curl', m:'Brachialis, forearms', lo:10,hi:15,r:60,inc:1,iso:1,ea:1, cue:'Thumbs up, elbows still.', alt:['cableCurl','preacher']},
  pullover:    {n:'Cable pullover', m:'Lats', lo:10,hi:15,r:60,inc:2.5,iso:1, st:1, cue:'Hinge slightly. Sweep the bar to your thighs with straight arms.', alt:['pulldown']},
  crunch:      {n:'Cable crunch', m:'Abs', lo:10,hi:15,r:60,inc:2.5,iso:1, cue:'Curl your ribs to your hips. The hips do not move.', alt:['kneeRaise']},
  // legs
  hackSquat:   {n:'Hack squat', m:'Quads, glutes', lo:6,hi:10,r:120,inc:5, st:1, cue:'As deep as you can with your lower back on the pad. Two seconds down.', alt:['legPress','squat']},
  squat:       {n:'Back squat', m:'Quads, glutes', lo:6,hi:10,r:120,inc:2.5, st:1, cue:'Heels raised if depth is a problem. Brace before each rep.'},
  legPress:    {n:'Leg press', m:'Quads, glutes', lo:8,hi:12,r:120,inc:5, st:1, cue:'Feet mid-platform. Deep, without your hips rolling up.', alt:['hackSquat','splitSquat']},
  splitSquat:  {n:'Bulgarian split squat', m:'Quads, glutes', lo:8,hi:12,r:90,inc:2,ea:1, st:1, cue:'Most of the weight on the front leg. Drop straight down.'},
  rdl:         {n:'Romanian deadlift', m:'Hamstrings, glutes', lo:8,hi:10,r:120,inc:2.5, st:1, cue:'Push your hips back until the hamstrings stop you. Bar stays close. Use straps.', alt:['backExt']},
  backExt:     {n:'45° back extension', m:'Hamstrings, glutes', lo:10,hi:15,r:90,inc:2.5, st:1, cue:'Round the upper back slightly and drive your hips into the pad.', alt:['dbRdl','lyingCurl']},
  hipThrust:   {n:'Hip thrust', m:'Glutes', lo:8,hi:12,r:120,inc:5, cue:'Chin down, ribs down. Hold the top for a second.', alt:['oneThrust','splitSquat']},
  legExt:      {n:'Leg extension', m:'Quads', lo:10,hi:15,r:75,inc:2.5,iso:1, cue:'Lean back a little. Three seconds down.', alt:['splitSquat','legPress']},
  seatedCurl:  {n:'Seated leg curl', m:'Hamstrings', lo:10,hi:15,r:75,inc:2.5,iso:1, st:1, cue:'Lean forward to stretch the hamstrings more.', alt:['lyingCurl']},
  lyingCurl:   {n:'Lying leg curl', m:'Hamstrings', lo:8,hi:12,r:75,inc:2.5,iso:1, cue:'Keep your hips on the pad.', alt:['seatedCurl']},
  standCalf:   {n:'Standing calf raise', m:'Calves', lo:8,hi:12,r:60,inc:5,iso:1, st:1, cue:'Two-second pause in the deepest stretch. Straight knees.', alt:['legPressCalf']},
  legPressCalf:{n:'Calf press on leg press', m:'Calves', lo:10,hi:15,r:60,inc:5,iso:1, st:1, cue:'Knees straight but not locked. Long stretch, full height, no bouncing.', alt:['standCalf']},
  seatedCalf:  {n:'Seated calf raise', m:'Calves, soleus', lo:10,hi:15,r:60,inc:2.5,iso:1, st:1, cue:'Pause at the bottom on every rep.', alt:['legPressCalf','standCalf']},
  adductor:    {n:'Adductor machine', m:'Inner thighs', lo:12,hi:15,r:60,inc:2.5,iso:1, st:1, cue:'Open to a comfortable stretch. Close slowly.', alt:['splitSquat']},
  kneeRaise:   {n:'Hanging knee raise', m:'Abs', lo:10,hi:15,r:60,inc:1,iso:1, cue:'Roll your hips up at the top. Log added weight, 0 for bodyweight.', alt:['crunch']},
  // hotel gym
  dbIncline2:  {n:'Dumbbell bench or incline press', m:'Chest', lo:8,hi:15,r:90,inc:2,ea:1, st:1, cue:'If the dumbbells are light, lower for 4 seconds and pause.'},
  dbShoulder2: {n:'Dumbbell shoulder press', m:'Shoulders', lo:8,hi:15,r:90,inc:2,ea:1, cue:'Seated or standing, full range.'},
  pushup:      {n:'Feet-raised push-up', m:'Chest, triceps', lo:10,hi:25,r:75,kg:0, st:1, cue:'Hands on books or handles for more depth. Stop 1 rep before failure.'},
  dbPullover:  {n:'Dumbbell pullover', m:'Lats', lo:10,hi:15,r:75,inc:2, st:1, cue:'Across a bench, slight elbow bend.'},
  rearRaise:   {n:'Bent-over rear raise', m:'Rear delts', lo:15,hi:20,r:60,inc:1,iso:1,ea:1, cue:'Chest on an incline bench if there is one.'},
  dbCurl:      {n:'Dumbbell curl', m:'Biceps', lo:10,hi:15,r:60,inc:1,iso:1,ea:1, cue:'Three seconds down.'},
  dbRdl:       {n:'Dumbbell Romanian deadlift', m:'Hamstrings, glutes', lo:10,hi:15,r:90,inc:2,ea:1, st:1, cue:'One leg at a time if the dumbbells are light.'},
  goblet:      {n:'Heel-raised goblet squat', m:'Quads', lo:12,hi:20,r:75,inc:2, st:1, cue:'Heels on small plates. Stay in the lower two thirds.'},
  oneCalf:     {n:'One-leg calf raise', m:'Calves', lo:12,hi:20,r:45,inc:2,iso:1, st:1, cue:'On a step, pause in the stretch.'},
  // no gym
  pikePush:    {n:'Pike push-up', m:'Shoulders', lo:8,hi:20,r:75,kg:0, cue:'Hips high, head travels in front of your hands.'},
  closePush:   {n:'Close-grip push-up', m:'Triceps', lo:10,hi:25,r:60,kg:0, cue:'Hands under your chest, elbows tucked.'},
  bandLateral: {n:'Band lateral raise', m:'Side delts', lo:15,hi:25,r:45,kg:0,iso:1, cue:'Stand on the band. Slow on the way down.'},
  bandRow:     {n:'Band row', m:'Mid back', lo:12,hi:25,r:60,kg:0, cue:'Anchor at chest height or around your feet. Pause at the ribs.'},
  bandPulldown:{n:'Band pulldown', m:'Lats', lo:12,hi:25,r:60,kg:0, st:1, cue:'Anchor over a closed door. Kneel for a longer stretch.'},
  bandCurl:    {n:'Band curl', m:'Biceps', lo:15,hi:25,r:45,kg:0,iso:1, cue:'Step on the band, elbows still.'},
  bandApart:   {n:'Band pull-apart', m:'Rear delts', lo:15,hi:25,r:45,kg:0,iso:1, cue:'Straight arms, wide arc.'},
  splitBody:   {n:'Split squat, back foot raised', m:'Quads, glutes', lo:12,hi:25,r:75,kg:0, st:1, cue:'Wear a loaded backpack. Three seconds down.'},
  slideCurl:   {n:'Sliding leg curl', m:'Hamstrings', lo:8,hi:15,r:60,kg:0, cue:'Heels on a towel, hips high all the time.'},
  oneThrust:   {n:'One-leg hip thrust', m:'Glutes', lo:12,hi:20,r:60,kg:0, cue:'Shoulders on the bed or sofa. Hold the top.'}
};

/* Each session is a list of blocks. A block with two exercises is a superset. */
const SESSIONS = {
  pushA:{n:'Push A', f:'Chest focus', g:'push', full:[[['inclineDB',3]],[['chestMachine',3]],[['cableLateral',3],['ohCable',3]],[['pecDeck',2],['pushdown',2]]]},
  pullA:{n:'Pull A', f:'Back width', g:'pull', full:[[['pullup',3]],[['chestRow',3]],[['reverseFly',3],['inclineCurl',3]],[['pullover',3],['crunch',3]]]},
  legsA:{n:'Legs A', f:'Quad focus', g:'legs', full:[[['hackSquat',3]],[['rdl',3]],[['legExt',3],['seatedCurl',3]],[['standCalf',4],['kneeRaise',4]]]},
  pushB:{n:'Push B', f:'Shoulder focus', g:'push', full:[[['shoulderPress',3]],[['bench',3]],[['dbLateral',3],['ohCable',3]],[['cableFly',2],['machineLateral',2]]]},
  pullB:{n:'Pull B', f:'Back thickness and arms', g:'pull', full:[[['cableRow',3]],[['neutralPulldown',3]],[['cableReverseFly',3],['preacher',3]],[['standCalf',3],['crunch',3]]]},
  legsB:{n:'Legs B', f:'Glutes and hamstrings', g:'legs', full:[[['legPress',3]],[['hipThrust',4]],[['seatedCurl',3],['legExt',3]],[['legPressCalf',3],['backExt',3]]]}
};
const AWAY = {
  hotel:{
    push:[[['dbIncline2',4]],[['dbShoulder2',3]],[['dbLateral',3],['ohDB',3]],[['pushup',2]]],
    pull:[[['dbRow',4]],[['dbPullover',3]],[['rearRaise',3],['dbCurl',3]],[['hammer',2]]],
    legs:[[['splitSquat',3]],[['dbRdl',3]],[['goblet',3],['oneCalf',3]],[['kneeRaise',2]]]
  },
  room:{
    push:[[['pushup',4]],[['pikePush',3]],[['bandLateral',3],['closePush',3]]],
    pull:[[['bandPulldown',4]],[['bandRow',4]],[['bandApart',3],['bandCurl',3]]],
    legs:[[['splitBody',4]],[['slideCurl',3]],[['oneThrust',3],['oneCalf',3]]]
  }
};
const WEEK = ['pushA','pullA','legsA','pushB','pullB','legsB',null]; // Monday to Sunday
const MODES = {full:'Full', express:'25 min', hotel:'Hotel gym', room:'No gym'};

const CARDIO = {
  easy:{n:'Easy cardio', min:40, d:'Brisk uphill walk, bike or cross-trainer at 115 to 135 beats per minute. You can still speak in full sentences.'},
  intervals:{n:'4 × 4 intervals', min:38, d:'Warm up 8 minutes. Then 4 rounds: 4 minutes hard at 160 to 172 beats per minute, 3 minutes easy. Cool down 5 minutes.'}
};

/* Reps to leave in reserve, by week of the block (1 to 5). [big lifts, small lifts] */
const EFFORT = [[3,2],[2,1],[2,1],[1,0],[1,0]];

function roadmap(route){
  const L=(id,w,n)=>({id,k:'hold',light:1,from:w,to:w,n});
  const head=[
    {id:'reset',k:'hold',light:1,from:1,to:1,n:'Reset',d:'About a third fewer sets, food at maintenance. You clear fatigue, collect your baseline and learn the app.'},
    {id:'cut1',k:'cut',from:2,to:6,n:'Fat loss, block 1',d:'A small deficit and full training. Steps go up every week.'},
    {...L('light1',7,'Light week'),d:'About a third fewer sets and maintenance food for 7 days. It clears fatigue before block 2.'},
    {id:'cut2',k:'cut',from:8,to:12,n:'Fat loss, block 2',d:'Same system, new loads. Most of the visible change happens here.'},
    {...L('light2',13,'Light week and review'),d:'Maintenance food over Easter. Repeat your blood tests and photos, then choose your route.'}
  ];
  const lean=[
    {id:'hold',k:'hold',from:14,to:15,n:'Hold your new weight',d:'Two weeks at maintenance so the result sticks.'},
    {id:'build1',k:'build',from:16,to:18,n:'Lean build, block 1',d:'About 185 kcal above maintenance. One more set on key lifts.'},
    {...L('light3',19,'Light week'),d:'About a third fewer sets, maintenance food.'},
    {id:'build2',k:'build',from:20,to:24,n:'Lean build, block 2',d:'Add load slowly. Weight should rise by 0.1 to 0.25% a week, no more.'}
  ];
  const more=[
    {id:'cut3',k:'cut',from:14,to:18,n:'Fat loss, block 3',d:'Only if you are still above 10% and feel good.'},
    {...L('light3',19,'Light week'),d:'About a third fewer sets, maintenance food.'},
    {id:'hold',k:'hold',from:20,to:21,n:'Hold your new weight',d:'Two weeks at maintenance so the result sticks.'},
    {id:'build1',k:'build',from:22,to:24,n:'Lean build',d:'About 185 kcal above maintenance.'}
  ];
  const tail=[
    {...L('light4',25,'Light week'),d:'About a third fewer sets before your last blood test.'},
    {id:'review',k:'hold',from:26,to:26,n:'Final review',d:'Photos, blood test and strength against day one. Then send your backup to Claude, your coach, for the next six months.'}
  ];
  return [...head,...(route==='cut'?more:lean),...tail];
}
const KIND = {cut:{n:'Fat loss',d:-365},hold:{n:'Maintenance',d:0},build:{n:'Lean build',d:185}};

/* Daily step goal by plan week */
const STEP_GOAL = w => w<=1?6000 : w===2?7000 : w===3?8000 : w<=13?9000 : 8000;

/* Large shops: closed on public holidays and on most Sundays. */
const HOLIDAYS = {'2026-12-24':'Christmas Eve','2026-12-25':'Christmas Day','2026-12-26':'Second day of Christmas','2027-01-01':'New Year\'s Day','2027-01-06':'Epiphany','2027-03-28':'Easter Sunday','2027-03-29':'Easter Monday','2027-05-01':'Labour Day','2027-05-03':'Constitution Day','2027-05-16':'Pentecost','2027-05-27':'Corpus Christi'};
const OPEN_SUNDAYS = ['2027-01-31','2027-03-21','2027-04-25','2027-06-27'];

const GAPS = [
  {ic:'walk', t:'Daily movement', s:'Your biggest gap', d:'Hard training does not make up for a day of sitting, and under 5,000 steps is low. In a review of 57 studies, 7,000 steps a day went with a 47% lower risk of early death than 2,000. Walking also burns fat without costing you recovery. Your goal climbs from 6,000 to 9,000 by week 4.'},
  {ic:'exit', t:'A plan for after the cut', s:'So the fat stays off', d:'Most people diet until they are lean, then have no next step. Yours is set: hold for two weeks, then a slow lean build with a calorie target.'},
  {ic:'calm', t:'Light weeks and maintenance weeks', s:'Every sixth week', d:'Six hard sessions a week build up fatigue. In one trial, a full week off added no muscle and cost a little strength. So you keep training, with about a third fewer sets. It rests your joints and puts your blood tests at the right moment.'},
  {ic:'moon', t:'Sleep after late training', s:'The hidden cost of late sessions', d:'In 14,689 people, hard exercise ending within 4 hours of sleep went with later and shorter sleep. In a small diet study, short sleep cut the share of weight lost as fat by 55%. Use the evening routine, and train at midday on Saturday.'},
  {ic:'heart', t:'Heart fitness', s:'Lifting alone does not cover it', d:'One cardio session on Sunday, alternating easy work and 4 × 4 intervals. Enough for your heart, too little to hurt your legs.'},
  {ic:'ruler', t:'A baseline you can trust', s:'A guess is not a baseline', d:'Guesses by eye are often several points too low. The app follows your 7-day weight average, your waist and your strength. A DXA scan in week 1 gives you a much better number.'},
  {ic:'tube', t:'Blood tests at the right moment', s:'After a light week, not after leg day', d:'Heavy lifting can raise liver markers for at least 7 days and make a healthy liver look ill. Your three tests all sit at the end of light weeks.'},
  {ic:'grain', t:'Checking for coeliac disease', s:'Gluten and lactose together', d:'Untreated coeliac disease can also cause lactose intolerance. If you have never been tested, ask for tTG-IgA and total IgA. The test only works while you still eat gluten, so talk to a doctor first if you have already stopped.'},
  {ic:'pill', t:'Supplement overlap', s:'Read the labels together', d:'Magnesium in Poland often comes with vitamin B6, and so do multivitamins. The European safe limit is 12 mg of B6 a day in total. Too much for months can damage nerves.'},
  {ic:'plane', t:'A travel and busy-week mode', s:'What usually breaks a plan', d:'Switch the day to Busy or Travel and the app changes your session and meals. Three short sessions a week are enough to hold your muscle.'},
  {ic:'stop', t:'Stop rules', s:'When to end the diet', d:'The weekly check-in watches sleep, mood, libido and strength. Two bad answers trigger a week at maintenance. The plan never takes you under about 8% body fat.'}
];

const RULES = [
  ['Missed a session?','Do it the next day and push the rest back, or skip it. Never do two in one day.'],
  ['Only 3 days this week?','Do one Push, one Pull and one Legs. You keep your muscle.'],
  ['Overate?','Go back to the plan at the next meal. Do not cut food the next day.'],
  ['Weight up overnight?','It is salt, carbs or late food. Only the 7-day average counts.'],
  ['Slept under 6 hours?','Tap "Slept badly" before training. The app removes one set per exercise.'],
  ['Ill with fever or chest symptoms?','No training. Eat at maintenance. Come back with one light session.'],
  ['One restaurant meal a week?','It is planned in. Swap it for Saturday dinner or Sunday lunch.'],
  ['Alcohol?','Up to 2 drinks a week during fat loss, never after training. Wheat beer and most beers contain gluten.']
];

/* Why the years after the plan go slowly. */
const SLOW = [
  ['Trained muscles grow slowly','In 21 weeks of heavy training, the thigh muscles of beginners grew 5.6%. Those of strength athletes did not grow. Body scans of professional rugby players barely changed over 7 years.'],
  ['More food does not speed it up','Men with about 10 years of lifting ate more for 8 weeks, 485 kcal a day by their own records. It gave them no clear extra muscle or strength. A 2026 review advises gaining only 0.1 to 0.25% of your weight a week.'],
  ['You have time','World-class powerlifters were at their strongest at 35 on average.'],
  ['What nobody has tested','Each step here has studies behind it. The full two-year cycle does not: the order is coaching judgement, so your results decide.']
];

const SOURCES = [
  ['Training volume and frequency','Pelland et al., Sports Medicine 2026','https://doi.org/10.1007/s40279-025-02344-w'],
  ['Weekly sets and training days','ACSM position stand, 2026','https://doi.org/10.1249/mss.0000000000003897'],
  ['Sets in one session','Remmert et al., Sports Medicine 2026','https://doi.org/10.1007/s40279-026-02590-6'],
  ['Rest between sets','Singer et al., 2024','https://doi.org/10.3389/fspor.2024.1429789'],
  ['Calf raises: standing or seated','Kinoshita et al., 2023','https://doi.org/10.3389/fphys.2023.1272106'],
  ['Leg curls: seated or lying','Maeo et al., 2021','https://doi.org/10.1249/mss.0000000000002523'],
  ['Triceps: overhead or pushdown','Maeo et al., 2023','https://doi.org/10.1080/17461391.2022.2100279'],
  ['Incline and preacher curls','Kobayashi et al., 2026','https://doi.org/10.1080/02640414.2026.2741751'],
  ['A week off in the middle of a program','Coleman et al., PeerJ 2024','https://doi.org/10.7717/peerj.16777'],
  ['Training close to failure','Robinson et al., Sports Medicine 2024','https://doi.org/10.1007/s40279-024-02069-2'],
  ['Supersets save time without costing growth','Zhang et al., Sports Medicine 2025','https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12011898/'],
  ['Training in the stretched position','Wolf et al., PeerJ 2025','https://peerj.com/articles/18904'],
  ['Keeping muscle on minimal training','Spiering et al., 2021','https://pubmed.ncbi.nlm.nih.gov/33629972/'],
  ['Losing about 0.7% a week protects muscle','Garthe et al., 2011','https://doi.org/10.1123/ijsnem.21.2.97'],
  ['Deficits above 500 kcal cost muscle','Murphy and Koehler, 2022','https://doi.org/10.1111/sms.14075'],
  ['Protein while dieting','Refalo et al., Strength and Conditioning Journal 2025','https://doi.org/10.1519/SSC.0000000000000888'],
  ['Muscle growth: limits and best practice','Trexler et al., Strength and Conditioning Journal 2026','https://doi.org/10.1519/SSC.0000000000000986'],
  ['Small and large calorie surpluses','Helms et al., Sports Medicine Open 2023','https://doi.org/10.1186/s40798-023-00651-y'],
  ['Extra calories after 10 years of lifting','Henselmans et al., Nutrients 2026','https://doi.org/10.3390/nu18121961'],
  ['Muscle growth in athletes and beginners','Ahtiainen et al., 2003','https://doi.org/10.1007/s00421-003-0833-3'],
  ['Body scans of rugby players over 7 years','McHugh et al., 2021','https://doi.org/10.1055/a-1403-2906'],
  ['Age of peak strength','Solberg et al., 2019','https://doi.org/10.1123/ijspp.2019-0093'],
  ['Sleep and fat loss','Nedeltcheva et al., 2010','https://doi.org/10.7326/0003-4819-153-7-201010050-00006'],
  ['Evening exercise and sleep','Leota et al., Nature Communications 2025','https://doi.org/10.1038/s41467-025-58271-x'],
  ['Caffeine and sleep','Gardiner et al., 2023','https://doi.org/10.1016/j.smrv.2023.101764'],
  ['Daily steps and health','Ding et al., Lancet Public Health 2025','https://doi.org/10.1016/S2468-2667(25)00164-1'],
  ['Creatine safety and dose','ISSN position stand, 2017','https://doi.org/10.1186/s12970-017-0173-z'],
  ['Vitamin D guidelines for Poland','Płudowski et al., 2023','https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9920487/'],
  ['Vitamin B6 upper limit','EFSA, 2023','https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10189633/'],
  ['Psyllium and LDL cholesterol','Jovanovski et al., 2018','https://doi.org/10.1093/ajcn/nqy115'],
  ['Liver markers after lifting','Pettersson et al., 2008','https://pmc.ncbi.nlm.nih.gov/articles/PMC2291230'],
  ['Blood pressure categories','ESC guideline, 2024','https://doi.org/10.1093/eurheartj/ehae178'],
  ['Coeliac testing','NICE guideline NG20','https://www.nice.org.uk/guidance/ng20/chapter/Recommendations'],
  ['Moje Zdrowie health check','NFZ','https://www.nfz.gov.pl/aktualnosci/aktualnosci-centrali/nie-czekaj-na-objawy-sprawdz-swoje-zdrowie-w-programie-moje-zdrowie%2C8775.html']
];
