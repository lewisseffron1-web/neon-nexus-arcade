'use strict';
/**
 * Makes lib/party/bomb-words.js, the word list for Word Bomb.
 *   node src/build-words.js enable1.txt
 * enable1.txt is ENABLE (Enhanced North American Benchmark Lexicon) by Alan Beale and M. Cooper, which its own
 * readme places "in the Public Domain for anyone to use as they see fit" (a copy of that readme:
 * github.com/BartMassey/wordlists, README-enable2k.txt). Downloaded from
 * raw.githubusercontent.com/dolph/dictionary/master/enable1.txt, 172,823 words, sha256 3f161302…b1a89.
 * The British spellings and modern words below were made for this site.
 */
const fs = require('fs'), path = require('path');
const list = fs.readFileSync(process.argv[2], 'utf8').toLowerCase().split(/\s+/).filter(w => /^[a-z]{2,28}$/.test(w));
const words = new Set(list), split = s => s.trim().split(/\s+/);

// ---------- British spellings the list lacks ----------
// -or to -our, only with endings that keep the u (so not "humorous" or "coloration")
const OUR = split('arbor ardor armor behavior candor clamor clangor color demeanor dolor enamor endeavor favor fervor flavor glamor harbor honor humor labor neighbor odor parlor rancor rigor rumor savior savor splendor succor tumor valor vapor vigor');
const our = new RegExp(`^(.*)(${OUR.join('|')})(s|ed|ing|ings|er|ers|able|ably|ableness|ful|fully|less|lessly|y|ies|ier|iest|ist|ists|ite|ites|itism|al|ally|hood|hoods|ly|liness|some|fast|man|men|ism|isms|way|ways)?$`);
// -er to -re
const RE = split('accouter caliber center epicenter fiber goiter liter luster meager meter miter niter ocher reconnoiter saber saltpeter scepter sepulcher somber specter theater amphitheater');
const re = new RegExp(`^((?:centi|milli|kilo|deci|nano|micro|deca|milli)?)(${RE.join('|')})(s|d|ed|ing|board|boards|glass|less|fold|piece|pieces|ly|ness)?$`);
const NOT_IZE = /^(.*siz|.*priz|.*seiz|.*capsiz|.*maiz|.*assiz|.*baiz|.*gliz|.*griz|.*friz)/;
const AE = [['anesthe', 'anaesthe'], ['anemi', 'anaemi'], ['pediatri', 'paediatri'], ['encyclopedi', 'encyclopaedi'], ['fetus', 'foetus'], ['fetal', 'foetal'], ['estrogen', 'oestrogen'], ['diarrhea', 'diarrhoea'], ['hemoglobin', 'haemoglobin'], ['hemorrh', 'haemorrh'], ['hemophil', 'haemophil'], ['medieval', 'mediaeval'], ['orthoped', 'orthopaed'], ['archeolog', 'archaeolog'], ['leukemi', 'leukaemi'], ['esophag', 'oesophag'], ['gynecolog', 'gynaecolog'], ['feces', 'faeces'], ['fecal', 'faecal'], ['cesarean', 'caesarean'], ['paleo', 'palaeo'], ['hemato', 'haemato'], ['septicemi', 'septicaemi'], ['toxemi', 'toxaemi'], ['primeval', 'primaeval'], ['ameb', 'amoeb'], ['celiac', 'coeliac'], ['edema', 'oedema'], ['homeopath', 'homoeopath'], ['etiolog', 'aetiolog'], ['sulfur', 'sulphur'], ['sulfat', 'sulphat'], ['sulfid', 'sulphid'], ['mold', 'mould'], ['molt', 'moult'], ['smolder', 'smoulder'], ['plow', 'plough'], ['mustach', 'moustach'], ['skeptic', 'sceptic'], ['aging', 'ageing'], ['jewelry', 'jewellery'], ['pajama', 'pyjama'], ['gray', 'grey'], ['artifact', 'artefact'], ['analyz', 'analys'], ['paralyz', 'paralys'], ['catalyz', 'catalys'], ['dialyz', 'dialys'], ['hydrolyz', 'hydrolys'], ['electrolyz', 'electrolys'], ['breathalyz', 'breathalys'], ['psychoanalyz', 'psychoanalys']];
const british = new Set(split(`
  tyre tyres kerb kerbs kerbside kerbstone kerbstones draughts draughty draughtier draughtiest draughtsman draughtsmen draughtboard cheque cheques chequebook chequebooks chequered
  programme programmes programmed aeroplane aeroplanes aluminium jewellery storey storeys storeyed skilful skilfully wilful wilfully wilfulness fulfil fulfils fulfilment instil instils enrol enrols enrolment enrolments
  distil distils instalment instalments cosy cosier cosiest cosily cosiness cosies gaol gaols gaoler axe speciality specialities maths whilst amongst learnt spelt burnt dreamt leant leapt smelt spoilt tonne tonnes yoghurt yoghurts
  doughnut doughnuts mum mums mummy mummies nappy nappies lorry lorries telly tellies loo loos practise practised practises practising licence licences defence defences offence offences pretence pretences
  ageing sceptical sceptic sceptics scepticism marvellous marvellously woollen woollens woolly travelling traveller travellers cancelled cancelling modelling modelled labelled labelling levelled levelling fuelled fuelling signalled signalling
  quarrelled quarrelling tunnelled tunnelling counsellor counsellors councillor councillors catalogue catalogues dialogue dialogues analogue analogues monologue monologues tranquillity tranquilliser tranquillisers tranquillise
  manoeuvre manoeuvres manoeuvred manoeuvring manoeuvrable manoeuvrability centring litre litres metre metres kilometre kilometres millimetre millimetres centimetre centimetres lacklustre theatregoer theatregoers fibreglass fibreoptic
  pyjamas moustache moustaches moustached plough ploughs ploughed ploughing ploughman ploughmen ploughshare snowplough snowploughs disc discs draught nought noughts mollusc molluscs
  arse chav cuppa cuppas crisps footie footy fortnight fortnights fortnightly gobsmacked gutted knackered innit wellies welly wellie bobble bobbles brolly brollies biccy biccies butty butties chippy chippies crikey blimey
  dodgem dodgems dustbin dustbins dustman dustmen fishmonger hoover hoovers hoovered hoovering jumper jumpers ladybird ladybirds lollipop lollipops lolly lollies milkman nan nans nana nanas pavement pavements petrol plimsoll plimsolls plaice
  prat prats pram prams quid rota rotas roundabout roundabouts satnav satnavs sellotape settee settees snog snogs spanner spanners swede swedes takeaway takeaways tombola tombolas trainers treacle twig wheelie wheelies whinge whinges whinged whingeing
  zebra conker conkers crumpet crumpets scone scones trifle trifles custard panto pantos pantomime postcode postcodes primary playtime playtimes plaster plasters sledge sledges sledging skint naff nicked numpty numpties rucksack rucksacks
  motorway motorways bookcase carpark minibus minibuses tarmac timetable timetables tracksuit tracksuits wardrobe windscreen windscreens yob yobs zimmer amid afterwards towards backwards forwards upwards downwards
  mousse paediatrician homely hedgehog hedgehogs badger adder plonker plonkers wally wallies telling orangey bloke blokes bloomer cagoule cagoules anorak anoraks duvet duvets`));
const add = w => { if (!words.has(w)) british.add(w); };
for (const w of list) {
  let m = w.match(our); if (m) add(m[1] + m[2].slice(0, -2) + 'our' + (m[3] || ''));
  m = w.match(re); if (m) { const s = m[3] || '', stem = m[1] + m[2].slice(0, -2) + 'r'; add(stem + (s === 'ing' ? 'ing' : 'e' + (s === 'ed' ? 'd' : s))); }
  if (/iz(e|es|ed|er|ers|ing|ings|able|ation|ations|ational)$/.test(w) && w.length > 6 && !NOT_IZE.test(w)) add(w.replace(/iz(?=(e|es|ed|er|ers|ing|ings|able|ation|ations|ational)$)/, 'is'));
  for (const [a, b] of AE) if (w.startsWith(a)) add(b + w.slice(a.length));
}
for (const w of [...british]) if (/^(moult(en|enly|o)$|evapour|rigouris|humourist|greyling|coenamour|manoeuvre(?!s?$|d$)|succour(y|ies)|flavourist|humourful|neurohumour|bastard)|^sulphuri[zs]/.test(w)) british.delete(w);

// ---------- words that arrived after ENABLE ----------
const modern = split(`
  internet internets email emails emailed emailing emailer selfie selfies app apps blog blogs blogged blogging blogger bloggers online offline website websites webpage webpages webcam webcams webcast webcasts webinar webinars wifi broadband
  smartphone smartphones smartwatch smartwatches iphone ipad laptop laptops desktop desktops tablet tablets touchscreen touchscreens touchpad touchpads trackpad trackpads chromebook chromebooks notebook
  podcast podcasts podcaster podcasters podcasting vlog vlogs vlogged vlogging vlogger vloggers youtube youtuber youtubers google googled googling googles tweet tweets tweeted tweeting retweet retweets retweeted hashtag hashtags emoji emojis emoticon emoticons
  meme memes avatar avatars gamer gamers gaming gameplay esports speedrun speedruns speedrunner respawn respawns respawned respawning multiplayer singleplayer powerup powerups joystick gamepad gamepads playlist playlists playthrough leaderboard leaderboards
  livestream livestreams livestreamed livestreaming streamer streamers clickbait trending unfriend unfriended unfollow unfollowed unfollows username usernames login logins logout signup signups popup popups
  download downloads downloaded downloading downloadable upload uploads uploaded uploading reboot rebooted malware spyware ransomware adware antivirus firewall firewalls phishing hacker hackers hackathon chatbot chatbots robotics screenshot screenshots
  screensaver wallpaper widget widgets plugin plugins toolbar toolbars dropdown homepage homepages inbox inboxes outbox attachment spam spammer spammers spammed cyberspace cyberbully cyberbullying cybersecurity crypto bitcoin bitcoins blockchain
  drone drones hoverboard hoverboards hybrid hybrids carpool satnav gluten vegan vegans veganism vegetarian smoothie smoothies latte lattes cappuccino barista baristas frappe chai panini sushi sashimi ramen udon wasabi edamame tofu hummus houmous falafel
  quinoa pesto ciabatta nacho nachos burrito burritos fajita fajitas quesadilla quesadillas guacamole kimchi kombucha granola brunch brunches cupcake cupcakes foodie foodies mocktail mocktails cronut
  staycation staycations mankini onesie onesies hoodie hoodies skort skorts jeggings leggings fleece beanie beanies fidget spinner spinners scooter scooters skatepark skateparks parkour snowboard snowboards snowboarded snowboarding snowboarder snowboarders
  wakeboard wakeboarding kitesurf kitesurfing paintball dodgeball zumba pilates jacuzzi karaoke anime manga cosplay cosplayer cosplayers sudoku animatronic animatronics biopic biopics prequel prequels sequel mockumentary sitcom sitcoms romcom romcoms
  lol rofl omg bestie besties frenemy frenemies bromance crowdfund crowdfunded crowdfunding crowdsource crowdsourced crowdsourcing lockdown lockdowns covid coronavirus coronaviruses vax vaxxed facemask facemasks
  microplastic microplastics microchip microchips nanobot nanobots nanotech exoplanet exoplanets biofuel biofuels biodiversity ecosystem upcycle upcycled upcycling recyclable recyclables rewilding tiktok photobomb photobombed photobombing photobombs photoshop photoshopped
  autocorrect autocorrected autofill autocomplete autoplay backend frontend codebase dataset datasets metadata database databases spreadsheet spreadsheets gigabyte gigabytes megabyte megabytes kilobyte terabyte terabytes megapixel megapixels pixel pixels pixelated
  unboxing binge binged bingeing binging fangirl fanboy fandom fandoms fanfic spoiler spoilers reboots cliffhanger superfan supervillain supervillains superhero superheroes velociraptor velociraptors
  barcode barcodes checkout checkouts cashback contactless sat smartboard whiteboard whiteboards homeschool homeschooled playdate playdates sleepover sleepovers preteen preteens tween tweens tweenager
  woke yolo zoomer zoomers boomer boomers noob noobs newbie newbies glitchy laggy lagged lag lags derp facepalm facepalms facepalmed headbutt headbutts headdesk mic mics remix remixed remixes remixing dubstep reggaeton synth synths grime
  ebook ebooks audiobook audiobooks paywall paywalls permalink wiki wikis wikipedia bluetooth dongle dongles router routers sim sims texted texting text texts voicemail voicemails videogame videogames`);

// ---------- never accepted: swearing, slurs and the crudest words ----------
const RUDE = /fuck|(?<!mi)shit(?!ak|tah|tim)|cunt|(?<!s)nigger|nigguh|asshole|bitch|cocksuck|dildo|porn|fellat|cunnil|masturbat|orgasm|ejaculat|(?<!scl|^c|^x|het)erotic|goddam|bollock|bollox|negro(?!ni|w)|^negrit|golliwog|gollywog|^(bed|in)?damn|^whor(?!l|t)|^slut|^piss|^wank|^bugger|^dyke|^chink(s|y|ed|ier|iest|ing)?$|^kike|^gook(s|y)?$|^spic(k|s|ks)?$|^wetback|squaws?$|^redskin|^spastic|^spaz|^cretin|^mongol(ism|isms|oid|oids)$|^mulatto|^lez|^fag(s|gy|got.*|ot.*)?$|^prostitut|^antiprostitut|^skank|^pimp(s|ed|ing)?$|^rap(e|es|ed|er|ers|ing|ist|ists)$|^antirape|^gyp(s|ped|per|pers|ping)?$|^jew(s|ed|ing|fish|fishes)?$|^frig(s|ged|ging)?$|^crap(s|ped|per|pers|ping|py|pier|piest)?$|^org(y|ies|iac|iastic|iastically|ic)$|^turd|bastard|^incest|^nympho(s)?$|^homosex(es)?$|^sext$/;
const RUDE_EXACT = new Set(split('arse arses ass asses badass badasses badassed jackass jackasses jiveass asslike tit tits titty titties boob boobs boobed boobing pussy pussies cock cocks dick dicks dicked dicking cum cums hos twat twats horny hornier horniest bunghole bungholes abo abos boche boches coon coons coolie coolies dago dagos dagoes darky darkie darkies honky honkie honkies homo homos jap japs kraut krauts nance nances nancy nancies nookie nookies nooky ofay ofays paki pickaninny pickaninnies piccaninny quadroon quadroons octoroon octoroons polack polacks bohunk bohunks poof poofs poofter poofters pouf putz putzes putzed putzing retard retards retarded sambo sambos schmuck schmucks shiksa shiksas shikse shikses sheeny sheenies sheenie shegetz shylock shylocks shylocked shylocking shtup shtups shvartze shvartzes schvartze schvartzes tranny trannies wog wogs wop wops yid yids hebe hebes whitey whiteys peckerwood peckerwoods pecker peckers poontang poontangs cooch cooches coozes cooze schlong schlongs shlong shlongs dyke pillock redneck rednecks jism jisms bulldyke bulldykes tushy jigaboo jigaboos injun injuns  slag slags'));
const ok = w => !RUDE.test(w) && !RUDE_EXACT.has(w);

for (const w of [...british, ...modern]) words.add(w);
const all = [...words].filter(ok).sort();

// ---------- pack: each word is a capital for how many letters it shares with the one before (A = 0), then the rest ----------
let packed = '', prev = '';
all.forEach((w, n) => {
  let i = 0; if (n % 64) while (i < 24 && prev[i] && prev[i] === w[i]) i++; // every 64th word is written out in full, so a look-up only unpacks 64
  packed += String.fromCharCode(65 + i) + w.slice(i); prev = w;
});

// ---------- the letters on the bomb: easy (1,000+ answers), medium (300+), hard (80+), each with plenty of short answers too ----------
const NO = new Set(split('ass tit cum fag nig sex cun pis ars wog wop jew gyp gay hoe dyk jap sod kik coc dic fuc shi hor rap'));
const count = {};
for (const w of all) {
  const seen = new Set(); for (let i = 0; i < w.length; i++) for (const n of [2, 3]) if (i + n <= w.length) seen.add(w.substr(i, n));
  for (const k of seen) { const c = count[k] = count[k] || [0, 0]; c[0]++; if (w.length < 8) c[1]++; }
}
const prompts = [[1000, 1e9, 150], [300, 1000, 60], [80, 300, 25]].map(([lo, hi, short]) => Object.keys(count).filter(k => !NO.has(k) && count[k][0] >= lo && count[k][0] < hi && count[k][1] >= short).sort());

const out = path.join(__dirname, '../lib/party/bomb-words.js');
fs.writeFileSync(out, `'use strict';
// Made by src/build-words.js, which says where the words come from (public domain) and how they are packed. Don't edit by hand.
exports.PROMPTS = [${prompts.map(p => `'${p.join(' ')}'`).join(',\n')}].map(s => s.split(' '));
exports.WORDS = '${packed}';
`);
console.log(all.length, 'words;', [...british].filter(w => !list.includes(w)).length, 'British and', modern.filter(w => !list.includes(w)).length, 'modern added;', [...words].filter(w => !ok(w)).length, 'left out; prompts', prompts.map(p => p.length).join(' / '), ';', fs.statSync(out).size, 'bytes');
if (process.env.SHOW) fs.writeFileSync(process.env.SHOW, JSON.stringify({ british: [...british].filter(w => !list.includes(w)), out: [...words].filter(w => !ok(w)), prompts }));
