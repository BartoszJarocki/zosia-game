// Everything the game says, in Polish.
// Each phrase returns a list of short segments; every segment is one pre-recorded clip.
// Mixing segments ("To jest em." + "Gdzie jest be?") keeps the clip count small.
import { CONFIG, WORDS, letterWord, wordChoices, letterName, sayWord } from '../config.js';
import { gapCount } from '../levels/train.js';
import { stripeRows, patternUnit } from '../levels/jupiter.js';
import { THINGS as SHALLOWS_THINGS } from '../levels/shallows.js';
import { BOATS } from '../levels/port.js';
import { numerals, STAR_COUNTS } from '../levels/stars.js';
import { PLANETS } from '../levels/telescope.js';
import { pick } from '../util.js';

const NUM = ['zero', 'jeden', 'dwa', 'trzy', 'cztery', 'pięć', 'sześć', 'siedem', 'osiem', 'dziewięć', 'dziesięć'];
const NUM_F = ['zero', 'jedna', 'dwie', ...NUM.slice(3)]; // feminine nouns: jedna kropka, dwie kropki
const NUM_GEN = ['zera', 'jednego', 'dwóch', 'trzech', 'czterech', 'pięciu', 'sześciu', 'siedmiu', 'ośmiu', 'dziewięciu', 'dziesięciu'];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/** A syllable as it is said: "Ma". */
const syl = (s) => cap(s.toLowerCase());
/** A letter's sound, held: "mmmm", "ssss" (only letters you can hold, see levels/parse.js SOUNDABLE). */
const PHON = { A: 'aaaa', E: 'eeee', F: 'ffff', H: 'hhhh', I: 'iiii', L: 'llll', M: 'mmmm', N: 'nnnn', O: 'oooo', R: 'rrrr', S: 'ssss', U: 'uuuu', W: 'wwww', Z: 'zzzz' };
const ph = (l) => PHON[l.toUpperCase()] || l;
/** "jedną kropkę", "dwie kropki", "pięć kropek" (accusative: "ma … ") */
const dotsAcc = (n) => (n === 1 ? 'jedną kropkę' : n <= 4 ? `${NUM_F[n]} kropki` : `${NUM[n]} kropek`);
const L = (l) => cap(letterName(l));
const word = (l) => letterWord(l)[0];
/** 1 smakołyk, 2–4 smakołyki, 5+ smakołyków */
const treats = (n) => (n === 1 ? 'smakołyk' : n >= 2 && n <= 4 ? 'smakołyki' : 'smakołyków');
/** 1 krater, 2–4 kratery, 5+ kraterów */
const craterWord = (n) => (n === 1 ? 'krater' : n <= 4 ? 'kratery' : 'kraterów');
/** jedno piętro, dwa piętra, pięć pięter */
const nFloors = (n) => (n === 1 ? 'jedno piętro' : n <= 4 ? `${NUM[n]} piętra` : `${NUM[n]} pięter`);

/**
 * What the end of a mission says she won: by the levels she gained (0, 1 or 2), and whether the badge is new to her shelf.
 * A run that gained no star and no new badge says nothing here. One statement that stands alone, so it works after
 * any place's line; a level number would only repeat the stars.
 */
const REWARD = [
  [null, 'Zdobywasz odznakę!'],
  ['Zdobywasz nową gwiazdkę!', 'Zdobywasz odznakę i nową gwiazdkę!'],
  ['Zdobywasz dwie nowe gwiazdki!', 'Zdobywasz odznakę i dwie nowe gwiazdki!'],
];

const voc = CONFIG.childVocative || CONFIG.childName;
const dat = CONFIG.childDative || CONFIG.childName;
const kid = CONFIG.childName;
const pup = CONFIG.pupNameSpoken || CONFIG.pupName;
const pupDat = CONFIG.pupDative || pup;
const pupGen = CONFIG.pupGenitive || pup;

// The Garage. Colours agree with the noun: klocek and koszyk are masculine, flaga feminine (czerwony klocek,
// czerwona flaga, do czerwonego koszyka).
const COLOUR = { red: ['czerwony', 'czerwona', 'czerwonego'], blue: ['niebieski', 'niebieska', 'niebieskiego'], yellow: ['żółty', 'żółta', 'żółtego'], green: ['zielony', 'zielona', 'zielonego'] };
const SIZE = { big: ['duży', 'dużego'], small: ['mały', 'małego'] };
const SHAPE = { circle: 'koło', square: 'kwadrat', triangle: 'trójkąt', heart: 'serduszko' };
/** Every shape Pluto can ask for: the Garage's names, and the ones only Pluto asks. */
const PLUTO_SHAPE = { ...SHAPE, star: 'gwiazda', oval: 'owal', rectangle: 'prostokąt', diamond: 'romb' };
const SHAPE_CLUE = { circle: 'Koło jest okrągłe!', square: 'Kwadrat ma cztery rogi!', triangle: 'Trójkąt ma trzy rogi!' };
const JUPITER_COLOUR = { white: 'biały', orange: 'pomarańczowy', brown: 'brązowy', red: 'czerwony' };
const stripeWords = (row) => row.map((c, i) => (i ? JUPITER_COLOUR[c] : cap(JUPITER_COLOUR[c])));
/** A block or basket by the rule she sorts by: colour or size (masculine forms). */
const sorted = (rule, v) => (rule === 'size' ? SIZE[v] : COLOUR[v]);
const SHALLOWS_SURPRISE = {
  kłoda: 'Taka duża, a pływa!',
  moneta: 'Taka mała, a tonie!',
};
const SATURN = {
  ice: { name: 'To jest lód.', ring: 'Gdzie jest lodowy pierścień?', right: 'Lód do lodu!', big: 'To duży kawałek lodu.', small: 'To mały kawałek lodu.' },
  rock: { name: 'To jest skała.', ring: 'Gdzie jest skalny pierścień?', right: 'Skała do skał!', big: 'To duży kawałek skały.', small: 'To mały kawałek skały.' },
};

export const PRAISE = ['Brawo!', 'Super!', 'Świetnie!', 'Hura!', 'Wspaniale!', 'Doskonale!'];
/** After a wrong tap, before the question again ("Nie, to nie ten." "Gdzie jest Zet?"). Always starts with "Nie". */
export const NO = ['Nie, to nie ten.', 'Nie, nie ten.'];
/** A step done right, before what it was ("Tak! Dwa!"). */
export const YES_STEP = ['Tak!', 'Brawo!', 'Super!'];
/** The River, "what comes next?" again after "Tak! Trzy!" */
const RIVER_ON = ['A dalej?', 'A teraz?'];

/** Where each place is, as in "Jedziemy …" / "Może …?" */
export const PLACE_TO = {
  rocket: 'do rakiety',
  harbour: 'do przystani',
  letters: 'do Kociego Parku',
  balloons: 'na Balonową Łąkę',
  name: 'do Literkowego Pociągu',
  cones: 'na Pachołkową Drogę',
  stones: 'nad rzekę',
  lookout: 'do Bazy',
  counting: 'do Domku ze Smakołykami',
  delivery: 'na pocztę',
  picnic: 'na piknik',
  garage: 'do garażu',
};
/** The island's little stories (adventure/events.js), by their line: [the place, what she sees there]. */
export const STORY_LINES = {
  eventTrain: ['name', 'Pociąg czeka na literki!'],
  eventCar: ['cones', 'Autko nie może przejechać! Na drodze stoją pachołki!'],
  eventDucks: ['stones', 'Zobacz! Kaczuszki pływają po rzece!'],
  eventHungry: ['counting', `${pup} ma ochotę na smakołyki!`],
  eventParcels: ['delivery', 'Ojej! Listonosz zgubił paczki!'],
  eventAnts: ['picnic', 'Zobacz! Mrówki idą na piknik!'],
  eventBird: ['picnic', 'Zobacz! Ptaszek przyleciał na piknik!'],
  eventWheel: ['garage', 'Ojej! Autko zgubiło koło!'],
  eventLift: ['lookout', 'Winda w Bazie już działa! Kto chce się przejechać?'],
  eventRocket: ['rocket', 'Rakieta jest gotowa do startu!'],
  eventSeal: ['harbour', 'Zobacz! Do przystani przypłynęła foka!'],
};
/** What the hub says when something new appears on the island, by reward type (adventure/world.js REWARDS). */
export const WORLD_LINES = {
  kitten: 'Zobacz! Uratowany kotek bawi się teraz koło parku!',
  bridge: 'Zobacz! Nad rzeką stoi nowy most!',
  train: 'Ciuch, ciuch! Pociąg jeździ teraz dookoła wyspy!',
  balloon: 'Nowy balonik przy Bazie!',
  'lookout-lights': 'Baza świeci kolorowymi światełkami!',
  treat: `Mniam! Nowy smakołyk w misce ${pupGen}!`,
  'traffic-light': 'Zobacz! Przy drodze stoją nowe światła!',
  cone: 'Zobacz! Nowy pachołek przy drodze!',
  parcel: 'Zobacz! Paczka czeka przy domku!',
  guest: 'Zobacz! Nowy gość na pikniku!',
  'lookout-kitten': 'Zobacz! Kotek macha do nas z Bazy!',
  'garage-car': 'Zobacz! Naprawione autko błyszczy!',
  bunting: 'Zobacz! Kolorowe chorągiewki przy garażu!',
};

/** "Misja w domu": one small real-world task at the end of a session, by the mission it follows (session/home-task.js). */
export const HOME_TASKS = {
  letters: `Poszukaj w książeczce literki ${L(kid[0])}, jak ${kid}!`,
  balloons: 'Poszukaj z mamą literek na pudełkach!',
  name: 'Napisz z mamą swoje imię!',
  cones: 'Pokaż mamie trzy paluszki!',
  stones: 'Policz z mamą kroki do drzwi!',
  counting: 'Policz łyżki przy obiedzie!',
  lookout: 'Pokaż mamie na paluszkach, ile kotków uratowałaś!',
  delivery: 'Znajdź w domu coś na Em, jak mama!',
  picnic: 'Kto ma więcej na talerzu, ty czy mama?',
  garage: 'Znajdź w domu coś okrągłego!',
  mercury: 'Policz z mamą guziki na swojej bluzce!',
  moon: 'Poszukaj z mamą Księżyca na niebie!',
  lighthouse: 'Policz z mamą, ile razy klaśniesz!',
  shallows: 'W kąpieli sprawdź z mamą, co pływa, a co tonie!',
  reef: 'Schowaj misia pod kocem i zapytaj mamę, gdzie jest miś!',
  port: `Klaśnij z mamą swoje imię po kawałku: ${kid.slice(0, 2)}-${kid.slice(2).toLowerCase()}!`,
  mars: 'Znajdź z mamą na spacerze czerwony kamyk!',
  saturn: 'Zajrzyj z mamą do zamrażarki. Czy jest tam lód?',
  pluto: 'Narysuj z mamą serduszko!',
  blackhole: 'Policz z mamą kamyki na spacerze!',
  stars: 'Poszukajcie wieczorem gwiazd na niebie!',
  venus: 'Znajdź w domu coś kwadratowego!',
  telescope: 'Poszukaj z mamą w książeczce planety z pierścieniami!',
  binoculars: 'Zrób z mamą lornetkę z dwóch rolek po papierze!',
  jupiter: 'Znajdź w domu coś w paski!',
  comet: 'Narysuj z mamą kometę z długim ogonem!',
};

export const PLACE_LINES = Object.fromEntries(Object.entries(PLACE_TO).map(([k, to]) => [k, `Jedziemy ${to}!`]));

const SPACE_DESTINATIONS = {
  sun: 'w stronę Słońca', mercury: 'na Merkurego', venus: 'na Wenus', earth: 'na Ziemię',
  moon: 'na Księżyc', mars: 'na Marsa', jupiter: 'do Jowisza',
  saturn: 'do Saturna', uranus: 'do Urana', neptune: 'do Neptuna',
  pluto: 'na Plutona', blackhole: 'zobaczyć czarną dziurę', comet: 'do komety', stars: 'do gwiazd',
};

export const SPACE_LINES = {
  helmets: ['Zakładamy kaski!'],
  air: ['W kosmosie nie ma powietrza, dlatego mamy kaski!'],
  board: ['Wsiadamy do rakiety!'],
  countdown: ['Odliczamy! Pięć, cztery, trzy, dwa, jeden!'],
  start: ['Naciśnij START!'],
  startAgain: ['Naciśnij wielki guzik START!'],
  lift: ['Start! Lecimy!'],
  earth: ['To nasza Ziemia!'],
  round: ['Ziemia jest okrągła jak piłka.'],
  map: ['Dokąd lecimy?'],
  again: ['Lecimy dalej czy do domu?'],
  home: ['Wracamy do domu!'],
  goodnight: ['Robi się późno. Wracamy do domu!'],
  inviteHome: ['Czas wracać do domu! Polecimy na Ziemię?'],
  more: ['Dotknij obrazka, a opowiem ci więcej!'],
};

export const SPACE_INVITE = Object.fromEntries(Object.entries(SPACE_DESTINATIONS).map(([kind, to]) => [kind, [`Może polecimy ${to}?`]]));
export const SPACE_TO = Object.fromEntries(Object.entries(SPACE_DESTINATIONS).map(([kind, to]) => [kind, `Lecimy ${to}!`]));

SPACE_INVITE.telescope = ['Może popatrzymy przez teleskop?'];
SPACE_TO.telescope = 'Patrzymy przez teleskop!';

export const TELESCOPE_NAMES = {
  sun: 'Słońce', mercury: 'Merkury', venus: 'Wenus', earth: 'Ziemia', moon: 'Księżyc',
  mars: 'Mars', jupiter: 'Jowisz', saturn: 'Saturn', uranus: 'Uran', neptune: 'Neptun',
  pluto: 'Pluton', comet: 'kometa', blackhole: 'czarna dziura',
};
export const TELESCOPE_FEATURES = {
  saturn: 'Która planeta ma wielkie pierścienie?',
  mars: 'Która planeta jest czerwona?',
  earth: 'Gdzie jest nasz dom?',
  jupiter: 'Która planeta jest największa?',
  comet: 'Co ma długi ogon?',
  pluto: 'Co ma jasne serduszko?',
  sun: 'Co świeci i grzeje?',
  venus: 'Która planeta jest najgorętsza?',
  uranus: 'Która planeta leży na boku?',
  neptune: 'Która planeta jest najdalej od Słońca?',
  moon: 'Co krąży wokół Ziemi?',
};
export const TELESCOPE_AFTER = {
  mercury: 'Merkurym', venus: 'Wenus', earth: 'Ziemi', mars: 'Marsie',
  jupiter: 'Jowiszu', saturn: 'Saturnie', uranus: 'Uranie',
};

const STAR_PICTURE_LINES = {
  mountain: 'To góra!',
  kite: 'To latawiec!',
  house: 'To domek!',
  rocket: 'To rakieta!',
  dipper: 'To Wielki Wóz! Wielki Wóz to siedem gwiazd.',
};

const BLACK_HOLE_GLOW = 'Wokół czarnej dziury świeci gorący gaz.';

export const SPACE_FACTS = {
  sun: [
    'To jest Słońce.',
    'Słońce to gwiazda, która daje nam światło i ciepło.',
    'Wokół Słońca krąży osiem planet.',
    'Nie patrzymy prosto na Słońce.',
  ],
  mercury: [
    'To jest Merkury.',
    'Te okrągłe dołki to kratery.',
    'Kratery powstały, gdy w Merkurego uderzyły skały z kosmosu.',
    'Merkury to najmniejsza planeta i jest najbliżej Słońca.',
  ],
  venus: [
    'To jest Wenus.',
    'Gęste chmury otulają całą Wenus.',
    'Gazy wokół Wenus trzymają ciepło jak kołdra.',
    'Na Wenus jest goręcej niż na Merkurym!',
  ],
  earth: [
    'To nasza Ziemia.',
    'Te niebieskie plamy to morza i oceany.',
    'Wokół Ziemi krąży Księżyc.',
    'Dzięki światłu Słońca na Ziemi rosną drzewa.',
  ],
  moon: [
    'To jest Księżyc.',
    'Na Księżycu są kratery, tak jak na Merkurym.',
    'Księżyc odbija światło Słońca.',
    'Księżyc widać też w dzień.',
  ],
  mars: [
    'To jest Mars.',
    'To rdza w pyle barwi Marsa na czerwono.',
    'Mars ma dwa małe księżyce.',
    'Na Marsie też jest lód!',
  ],
  jupiter: [
    'To jest Jowisz.',
    'Te kolorowe paski na Jowiszu to chmury.',
    'Wielka Czerwona Plama to ogromna burza.',
    'Jowisz jest największą planetą w Układzie Słonecznym.',
  ],
  saturn: [
    'To jest Saturn.',
    'Saturn ma wielkie pierścienie.',
    'Pierścienie tworzą kawałki lodu i skał.',
    'Niektóre bryły lodu są tak duże jak dom!',
  ],
  uranus: [
    'To jest Uran.',
    'Uran kręci się na boku.',
    'Uran też ma pierścienie, ale są bardzo cienkie.',
    'Na Uranie nie ma twardej ziemi, na której można stanąć.',
  ],
  neptune: [
    'To jest Neptun.',
    'Ze wszystkich planet Neptun jest najdalej od Słońca.',
    'Na Neptunie wieją silniejsze wiatry niż na Ziemi!',
    'Neptun ma pierścienie, ale trudno je zobaczyć.',
  ],
  pluto: [
    'To jest Pluton.',
    'Pluton to planeta karłowata.',
    'Widzisz jasną plamę w kształcie serca?',
    'Na Plutonie są góry z lodu!',
  ],
  blackhole: [
    'To jest czarna dziura.',
    'Z czarnej dziury nie wydostaje się nawet światło.',
    BLACK_HOLE_GLOW,
    'Ta czarna dziura jest bardzo daleko od Ziemi.',
  ],
  comet: [
    'To jest kometa.',
    'Gdy kometa zbliża się do Słońca, rośnie jej ogon.',
    'W środku komety są lód i pył.',
    'Słońce ogrzewa lód, a z lodu powstaje gaz.',
  ],
  stars: [
    'To są gwiazdy.',
    'Siedem gwiazd tworzy na niebie Wielki Wóz.',
    'Gwiazdy świecą własnym światłem, tak jak Słońce.',
    'Gwiazdy wyglądają jak kropeczki, bo są bardzo daleko.',
  ],
};

const ORDINALS = ['pierwsza', 'druga', 'trzecia', 'czwarta', 'piąta', 'szósta', 'siódma', 'ósma'];
export const PLANET_ORDER_LINES = Object.fromEntries(PLANETS.map((kind, i) =>
  [kind, `${TELESCOPE_NAMES[kind]} to ${ORDINALS[i]} planeta od Słońca.`]));
export const PLANET_CHANT = `${PLANETS.map((kind) => TELESCOPE_NAMES[kind]).join(', ')}!`;
/** Seconds into the chant at which each name begins, so each planet lights as it is named. Set these from the recorded clip. */
export const PLANET_CHANT_AT = [0, 1, 2, 2.9, 3.8, 4.8, 5.9, 6.7];

export const SEA_LINES = {
  jackets: ['Zakładamy kamizelki!'],
  board: ['Wsiadamy do łódki!'],
  start: ['Zatrąb! Płyniemy!'],
  startAgain: ['Naciśnij wielki róg!'],
  cast: ['Tuu-tuu! Płyniemy!'],
  map: ['Gdzie popłyniemy?'],
  again: ['Płyniemy dalej czy do domu?'],
  home: ['Wracamy na wyspę!'],
  goodnight: ['Robi się późno. Wracamy na wyspę.'],
  inviteHome: ['Czas wracać na wyspę!'],
  more: ['Dotknij obrazka, a opowiem ci więcej!'],
};

const SEA_DESTINATIONS = {
  island: 'na wyspę', buoy: 'do boi', shallows: 'na plażę', seal: 'do foki',
  lighthouse: 'do latarni', gulls: 'do mew', reef: 'na rafę', port: 'do portu',
};

export const SEA_INVITE = Object.fromEntries(Object.entries(SEA_DESTINATIONS).map(([kind, to]) => [kind, [`Może popłyniemy ${to}?`]]));
export const SEA_TO = Object.fromEntries(Object.entries(SEA_DESTINATIONS).map(([kind, to]) => [kind, `Płyniemy ${to}!`]));
SEA_INVITE.binoculars = ['Może popatrzymy przez lornetkę?'];
SEA_TO.binoculars = 'Patrzymy przez lornetkę!';

/** Each stop of the bay: its name line, then three facts (as SPACE_FACTS). Each was checked against two sources. */
export const SEA_FACTS = {
  island: [
    'To nasza wyspa.',
    'Dookoła wyspy jest woda.',
    'Fale przynoszą na plażę muszelki.',
    'Z daleka wyspa wydaje się malutka.',
  ],
  buoy: [
    'To jest boja.',
    'Boja pokazuje łódkom drogę.',
    'Łańcuch trzyma boję, żeby nie odpłynęła.',
    'Ta boja w nocy świeci, żeby łódki ją widziały.',
  ],
  shallows: [
    'To jest plaża.',
    'Przy plaży woda jest płytka.',
    'Piasek to drobniutkie kamyki i kawałki muszelek.',
    'Woda w morzu jest słona.',
  ],
  seal: [
    'To jest foka.',
    'Foka odpoczywa na kamieniu.',
    'Po lądzie foka sunie na brzuchu.',
    'Foka nurkuje, a potem wypływa, żeby nabrać powietrza.',
  ],
  lighthouse: [
    'To jest latarnia morska.',
    'Latarnia świeci w nocy, żeby łódki trafiły do domu.',
    'Każda latarnia mruga po swojemu.',
    'Latarnia jest wysoka, żeby jej światło było widać z daleka.',
  ],
  gulls: [
    'To są mewy.',
    'Mewy szukają ryb.',
    'Mewa umie latać, chodzić i pływać.',
    'Małe mewy są szare i mają ciemne plamki.',
  ],
  reef: [
    'To jest rafa.',
    'Krab chodzi bokiem.',
    'Ośmiornica ma osiem ramion.',
    'Koral wygląda jak krzaczek, ale to malutkie zwierzątka.',
  ],
  port: [
    'To jest port.',
    'W porcie łódki odpoczywają.',
    'Falochron zatrzymuje duże fale.',
    'Każda łódka ma imię.',
  ],
};
/**
 * The island: two true things about each of eight things she can tap there, each with its picture (world/island-facts.js).
 * Not places to go: a tap says one line, the next tap the other.
 */
export const ISLAND_FACTS = {
  windmill: ['Wiatr kręci wiatrakiem.', 'Wiatrak miele ziarno na mąkę.', 'Z mąki piecze się chleb.', 'Wysokie, białe wiatraki robią prąd.'],
  butterfly: ['Motyl pije nektar z kwiatów.', 'Motyl był kiedyś gąsienicą.', 'Motyl ma cztery skrzydła.', 'Motyl smakuje nogami.'],
  bird: ['Ptak buduje gniazdo z gałązek.', 'Z jajek wykluwają się pisklęta.', 'Ptak przynosi pisklętom robaki.', 'Jesienią wiele ptaków odlatuje do ciepłych krajów.'],
  cloud: ['Z chmury pada deszcz.', 'Kwiat pije wodę korzeniami.', 'Chmura to mnóstwo kropelek wody.', 'Gdy pada deszcz i świeci słońce, bywa tęcza.'],
  lighthouse: [...SEA_FACTS.lighthouse.slice(1, 4), 'Dawno temu w latarni palił się ogień.'],
  tree: ['Z kwiatu jabłoni rośnie jabłko.', 'W jabłku są pestki. Z pestki może wyrosnąć drzewo.', 'Pszczoły pomagają jabłoni. Dzięki nim rosną jabłka.', 'W pniu są kółka. Jedno kółko to jeden rok.'],
  house: ['Kot myje się językiem.', 'W ciemności kot widzi lepiej niż my.', 'Wąsami kot wyczuwa, co jest blisko.', 'Kot często mruczy, gdy mu dobrze.'],
  boat: ['Wiatr dmucha w żagiel i łódka płynie.', 'Patyk pływa, a kamień tonie.', 'Kotwica trzyma łódkę w miejscu.', 'Kamizelka pomaga unosić się na wodzie.'],
};
/** In winter the first fact of these is another one: it is what she sees. */
export const WINTER_FACTS = { cloud: 'Zimą z chmury pada śnieg.' };
/** What Chase says about the season when she comes to the island: one of the two, by the day. Each is there to be seen. */
export const SEASON_LINES = {
  spring: ['Jest wiosna. Kwitną drzewa.', 'Jest wiosna. Drzewa mają nowe liście.'],
  summer: ['Jest lato. Na jabłoni rosną jabłka.', 'Jest lato. Na łące jest dużo kwiatów.'],
  autumn: ['Jest jesień. Liście zmieniają kolor.', 'Jest jesień. Liście spadają z drzew.'],
  winter: ['Jest zima. Pada śnieg.', 'Jest zima. Wiele drzew nie ma liści.'],
};
/** What the card of a stop is called. */
export const SEA_NAMES = {
  island: 'Nasza wyspa', buoy: 'Boja', shallows: 'Plaża', seal: 'Foka',
  lighthouse: 'Latarnia morska', gulls: 'Mewy', reef: 'Rafa', port: 'Port',
};

/** What she finds through the binoculars: its name, and the question about what is special there. */
export const SEA_THING_NAMES = {
  buoy: 'boja', seal: 'foka', lighthouse: 'latarnia morska', gull: 'mewa', boat: 'łódka',
  crab: 'krab', octopus: 'ośmiornica', coral: 'koral', shell: 'muszelka',
};
export const SEA_THING_FEATURES = {
  buoy: 'Co pokazuje łódkom drogę?',
  seal: 'Kto po lądzie sunie na brzuchu?',
  lighthouse: 'Co świeci w nocy z wysoka?',
  gull: 'Kto umie latać?',
  boat: 'Co odpoczywa w porcie?',
  crab: 'Kto chodzi bokiem?',
  octopus: 'Kto ma osiem ramion?',
  coral: 'Co wygląda jak krzaczek?',
  shell: 'Co fale przynoszą na plażę?',
};

/** After a game Chase may ask about something on the island she has already heard about (adventure/after-game.js ASKS). */
export const ISLAND_QUESTIONS = {
  windmill: 'Co miele ziarno na mąkę?',
  butterfly: 'Kto był kiedyś gąsienicą?',
  bird: 'Kto buduje gniazdo z gałązek?',
  cloud: 'Skąd pada deszcz?',
  lighthouse: SEA_THING_FEATURES.lighthouse,
  tree: 'Gdzie rosną jabłka?',
};
export const WINTER_QUESTIONS = { cloud: 'Skąd pada śnieg?' };

/** The reef: the exact Polish place forms and animal forms, kept as data. */
export const REEF_FACTS = [
  'Krab chodzi bokiem.',
  'Ośmiornica ma osiem ramion.',
  'Pod wodą mieszkają kraby i rozgwiazdy.',
];
export const REEF_PLACES = {
  'na:rock': 'na kamieniu',
  'pod:rock': 'pod kamieniem',
  'obok:rock': 'obok kamienia',
  'w:shell': 'w muszli',
  'obok:shell': 'obok muszli',
};
export const REEF_ANIMALS = {
  crab: { nom: 'krab', acc: 'kraba', which: 'Który' },
  starfish: { nom: 'rozgwiazda', acc: 'rozgwiazdę', which: 'Która' },
  fish: { nom: 'rybka', acc: 'rybkę', which: 'Która' },
  octopus: { nom: 'ośmiornica', acc: 'ośmiornicę', which: 'Która' },
};
const reefPlace = (word, on) => REEF_PLACES[`${word}:${on}`];

// The lines of SPACE_FACTS the Telescope may say once the place has gone from the screen, its first choice first (the
// others point at a picture, or only name the place). line: its index · not: the places whose question it must not come
// right before, because it says what is asked, names the answer or leads her to another one (naming its own place does
// not count: "Tak! To jest ..." just has) · after: the line it leans on, told earlier in the sitting.
const TELESCOPE_FACT_LINES = {
  sun: [{ line: 2, not: ['moon'] }, { line: 1, not: ['sun', 'venus'] }, { line: 3 }], // ("krąży" before "co krąży?"; "światło i ciepło")
  mercury: [{ line: 3, not: ['sun', 'venus'] }, { line: 2 }], // ("najbliżej Słońca" before "która jest najgorętsza?")
  venus: [{ line: 2, not: ['venus', 'sun'] }, { line: 1 }, { line: 3, not: ['venus', 'mercury', 'sun'] }],
  earth: [{ line: 3, not: ['sun'] }, { line: 2, not: ['moon'] }],
  moon: [{ line: 1, not: ['mercury'] }, { line: 2, not: ['sun'] }, { line: 3 }],
  mars: [{ line: 1, not: ['mars'] }, { line: 2, not: ['moon'] }, { line: 3 }], // ("dwa małe księżyce", "co krąży?")
  jupiter: [{ line: 2, not: ['mars'] }, { line: 3, not: ['jupiter'] }], // ("Czerwona", "która jest czerwona?")
  saturn: [{ line: 2, not: ['saturn'] }, { line: 3, not: ['earth'], after: 2 }, { line: 1, not: ['saturn'] }], // ("jak dom")
  uranus: [{ line: 2, not: ['saturn'] }, { line: 1, not: ['uranus'] }, { line: 3, not: ['earth'] }], // ("ziemi")
  neptune: [{ line: 2, not: ['earth'] }, { line: 3, not: ['saturn'] }, { line: 1, not: ['neptune', 'sun'] }],
  pluto: [{ line: 1 }, { line: 3 }],
  blackhole: [{ line: 1 }, { line: 2, not: ['sun', 'venus'] }],
  comet: [{ line: 2 }, { line: 3, not: ['sun'], after: 2 }, { line: 1, not: ['comet', 'sun'] }],
};

// The same for the Binoculars: facts of the bay's stops. of: the stop.
const SEA_THING_FACTS = {
  buoy: [{ of: 'buoy', line: 2 }, { of: 'buoy', line: 1, not: ['buoy'] }],
  seal: [{ of: 'seal', line: 3 }, { of: 'seal', line: 1 }, { of: 'seal', line: 2, not: ['seal'] }],
  lighthouse: [{ of: 'lighthouse', line: 2, not: ['lighthouse'] }, { of: 'lighthouse', line: 1, not: ['lighthouse', 'buoy', 'boat'] }, { of: 'lighthouse', line: 3, not: ['lighthouse'] }],
  gull: [{ of: 'gulls', line: 1 }, { of: 'gulls', line: 3 }, { of: 'gulls', line: 2, not: ['gull'] }],
  boat: [{ of: 'port', line: 3 }, { of: 'port', line: 1, not: ['boat'] }],
  crab: [{ of: 'reef', line: 1, not: ['crab'] }],
  octopus: [{ of: 'reef', line: 2, not: ['octopus'] }],
  coral: [{ of: 'reef', line: 3, not: ['coral'] }],
  shell: [{ of: 'shallows', line: 2 }, { of: 'island', line: 2, not: ['shell'] }],
};
/** One line whose turn it is: one not told comes first, then the one begun longest ago. */
const inTurn = (lines, told, begun) => lines
  .sort((a, b) => told.includes(a) - told.includes(b) || begun.indexOf(a) - begun.indexOf(b))
  .slice(0, 1);

export const T = {
  binocularsStart: () => ['Patrzymy przez lornetkę!'],
  binocularsName: (kind) => [`Gdzie jest ${SEA_THING_NAMES[kind]}?`],
  binocularsFeature: (kind) => [SEA_THING_FEATURES[kind]],
  binocularsThis: (kind) => [`To jest ${SEA_THING_NAMES[kind]}.`],
  /** One fact about a thing at sea, or none (as telescopeFact). */
  binocularsFact: (kind, next, told = [], begun = told) => inTurn(SEA_THING_FACTS[kind]
    .filter((f) => !f.not?.includes(next)).map((f) => SEA_FACTS[f.of][f.line]), told, begun),
  binocularsDone: () => ['Brawo! Znasz już morze!'],
  telescopeStart: () => ['Patrzymy przez teleskop!'],
  telescopeMatch: () => ['Znajdź taki sam!'],
  telescopeName: (kind) => [`Gdzie jest ${TELESCOPE_NAMES[kind]}?`],
  telescopeFeature: (kind) => [TELESCOPE_FEATURES[kind]],
  telescopeOrder: (kind) => [`Co jest po ${TELESCOPE_AFTER[kind]}?`],
  telescopeRight: (kind) => [`Tak! To jest ${TELESCOPE_NAMES[kind]}.`],
  /** One fact about kind, or none. next: the place asked right after, where only words ask for it. told: the lines she
   *  has heard to the end in this sitting. begun: the lines started, the latest last. One not told comes first, then the
   *  one begun longest ago. */
  telescopeFact: (kind, next, told = [], begun = told) => inTurn(TELESCOPE_FACT_LINES[kind]
    .filter((f) => !f.not?.includes(next) && (!f.after || told.includes(SPACE_FACTS[kind][f.after])))
    .map((f) => SPACE_FACTS[kind][f.line]), told, begun),
  telescopeDone: () => ['Brawo! Znasz już kosmos!'],
  starsStart: () => ['Jesteśmy wśród gwiazd! Połączymy gwiazdki i zobaczymy obrazek.'],
  starsAsk: (nums, order = 'up') => (order === 'up'
    ? [`${nums.map((n, i) => i ? NUM[n] : cap(NUM[n])).join(', ')}, a co dalej?`]
    : [...nums.slice(-3).flatMap((n) => T.number(n)), RIVER_ON[0]]), // ("Pięć! Cztery! A dalej?": the clips of the numbers and of the river's "A dalej?")
  starsRule: (order) => [{ down: 'Liczymy od tyłu!', twos: 'Liczymy co dwa!' }[order]],
  starsHelp: (n) => [`Teraz numer ${NUM[n]}!`],
  starsPicture: (id) => [STAR_PICTURE_LINES[id]],
  starsDone: () => ['Brawo! Ułożyłaś obrazki z gwiazd!'],
  number: (n) => [`${cap(NUM[n])}!`],
  praise: (i) => [PRAISE[i]],

  // hub
  greet: () => [`Cześć, ${voc}! ${pup} gotowy do akcji! Dokąd jedziemy?`],
  hubAgain: () => ['Dokąd teraz jedziemy?', 'Wybierz nową misję!', 'Brawo! Gdzie teraz?'], // (after a finished mission)
  hubBack: () => ['Dokąd teraz jedziemy?'], // (back without finishing: no "Brawo!")
  suggest: (kind) => [`Może ${PLACE_TO[kind]}?`],
  tapStar: () => ['Dotknij gwiazdki!'],
  finaleCall: () => ['Teraz wielka misja w Bazie! Dotknij Bazy!'],
  sessionDone: () => [`Wspaniała przygoda, ${voc}! Psi Patrol dziękuje!`],
  playOn: () => ['Możesz dalej się bawić!'],
  homeTask: (kind) => (HOME_TASKS[kind] ? ['Misja w domu!', HOME_TASKS[kind]] : []),
  goodnight: () => [`Dobranoc, ${voc}! Do jutra!`],
  nightSky: () => ['Popatrz! Na niebie świeci Księżyc i Wielki Wóz.'],
  asleep: () => [`${pup} śpi… Do jutra!`],
  // the celebration, after the badge line ("again" or the island?)
  againOrIsland: () => ['Jeszcze raz czy na wyspę?'],
  againOrSpace: () => ['Jeszcze raz czy lecimy dalej?'],
  againOrSea: () => ['Jeszcze raz czy płyniemy dalej?'],
  moonStart: () => ['Jesteśmy na Księżycu! Tu skacze się wysoko i powoli.'],
  moonJump: (n) => [`Skocz ${NUM[n]} ${n === 1 ? 'raz' : 'razy'}!`],
  moonJumpShort: (n) => [`${cap(NUM[n])} ${n === 1 ? 'raz' : 'razy'}!`],
  moonHelp: () => [`Dotknij ${pupGen}, to skoczy!`],
  moonFlag: () => ['Dotknij flagi, kiedy skończysz!'],
  moonTooFew: () => ['Za mało! Skacz dalej!'],
  moonTooMany: () => ['Za dużo! Teraz dobrze?'], // (the flag line follows it: the help ladder's own "ask again")
  moonWatch: () => ['Patrz, jak skacze!'],
  moonHowMany: () => ['Ile było skoków?'],
  moonFact: () => ['Na Księżycu nie ma wiatru. Ślady zostają!'],
  moonDone: () => ['Brawo! Ale wysoko skakaliśmy!'],
  lighthouseStart: () => ['Robi się wieczór. Łódki wracają do domu.'],
  lighthouseWhy: () => ['Latarnia świeci w nocy, żeby łódki trafiły do domu.'],
  lighthouseEach: () => ['Każda latarnia mruga po swojemu.'],
  lighthouseHowMany: () => ['Ile razy mrugnęła latarnia?'],
  lighthouseMake: (n) => [`Mrugnij ${NUM[n]} ${n === 1 ? 'raz' : 'razy'}!`],
  lighthouseMore: () => ['Mrugnij o jeden raz więcej!'],
  lighthouseDoneTap: () => ['Gotowe? Dotknij łódki!'],
  lighthouseHome: () => ['Łódka bezpiecznie wróciła do domu!'],
  lighthouseTooFew: () => ['Za mało! Policz jeszcze raz!'],
  lighthouseTooMany: () => ['Za dużo! Policz jeszcze raz!'],
  lighthouseCountHelp: () => ['Dotknij latarni i policz mrugnięcia!'],
  lighthouseDone: () => ['Brawo! Wszystkie łódki są w domu!'],
  shallowsStart: () => ['Tu jest płytko.', 'Widać piasek na dnie.'],
  shallowsDrop: () => ['Wrzuć to do wody!'],
  shallowsAsk: () => ['Pływa czy tonie?'],
  shallowsWhere: () => ['Gdzie to położymy?'],
  shallowsThing: (thing) => [`${thing.name} ${thing.side === 'float' ? 'pływa' : 'tonie'}!`],
  shallowsLook: (thing) => [`Popatrz! ${thing.name} ${thing.side === 'float' ? 'pływa' : 'tonie'}!`],
  shallowsSurprise: (thing) => (SHALLOWS_SURPRISE[thing.id] ? [SHALLOWS_SURPRISE[thing.id]] : []),
  shallowsDone: () => ['Brawo! Wiesz, co pływa, a co tonie!'],
  reefStart: (i) => ['Jesteśmy na rafie!', REEF_FACTS[i % REEF_FACTS.length]],
  reefAsk: (animal, word, on) => [`${REEF_ANIMALS[animal].which} ${REEF_ANIMALS[animal].nom} jest ${reefPlace(word, on)}?`],
  reefRight: (animal, word, on) => [`Tak! ${cap(REEF_ANIMALS[animal].nom)} jest ${reefPlace(word, on)}.`],
  reefPlaceAsk: (animal, word, on) => [`Połóż ${REEF_ANIMALS[animal].acc} ${reefPlace(word, on)}.`],
  reefPlaceLook: () => ['Popatrz na wszystkie miejsca.'],
  reefDone: () => ['Brawo! Znalazłaś wszystkie zwierzątka na rafie!'],
  portStart: () => ['W porcie łódki odpoczywają. Każda łódka ma imię.'],
  portName: (word) => [`Ta łódka nazywa się ${sayWord(word)}.`],
  portToot: () => ['Zatrąb jej imię po kawałku!'],
  portDone: () => ['Gotowe? Dotknij łódki!'],
  portWhich: (n) => [`Która łódka ma ${n === 1 ? 'jeden kawałek' : n === 2 ? 'dwa kawałki' : 'trzy kawałki'}?`],
  portHas: (n) => [`Ta łódka ma ${n === 1 ? 'jeden kawałek' : n === 2 ? 'dwa kawałki' : 'trzy kawałki'}.`],
  portRight: (n) => [`Tak! Ta łódka ma ${n === 1 ? 'jeden kawałek' : n === 2 ? 'dwa kawałki' : 'trzy kawałki'}.`],
  portTooFew: () => ['Za mało! Posłuchaj jeszcze raz.'],
  portTooMany: () => ['Za dużo! Posłuchaj jeszcze raz.'],
  portHelp: () => ['Dotknij rogu i zatrąb raz na każdy kawałek!'],
  portSuccess: () => ['Brawo! Łódka wypływa w morze!'],
  portFinished: () => ['Brawo! Wszystkie łódki wypłynęły w morze!'],
  plutoStart: () => ['Jesteśmy na Plutonie! Pluton to planeta karłowata. Pluton ma jasne serduszko.'],
  plutoAsk: (shape) => [`Gdzie jest ${PLUTO_SHAPE[shape]}?`],
  plutoRight: (shape) => [`To jest ${PLUTO_SHAPE[shape]}!`],
  plutoDone: () => ['Brawo! Serduszko Plutona świeci!'],
  blackholeStart: () => ['Patrzymy przez okno rakiety. Czarna dziura jest bardzo daleko.'],
  blackholeDrop: (n) => [`Wypuść ${NUM[n]} ${n === 1 ? 'kamyk' : n < 5 ? 'kamyki' : 'kamyków'}!`],
  blackholeDropShort: (n) => [`${cap(NUM[n])} ${n === 1 ? 'kamyk' : n < 5 ? 'kamyki' : 'kamyków'}!`],
  blackholeHelp: () => ['Dotknij kamyka, to poleci!'],
  blackholeGlow: () => [BLACK_HOLE_GLOW],
  blackholeButton: () => ['Dotknij guzika, kiedy skończysz!'],
  blackholeTooFew: () => ['Za mało! Wypuść jeszcze!'],
  blackholeTooMany: () => ['Za dużo! Policz jeszcze raz!'],
  blackholeFell: (k) => [`${cap(NUM[k])} ${k === 1 ? 'wpadł' : k < 5 ? 'wpadły' : 'wpadło'}.`],
  blackholeLeft: () => ['Ile zostało?'],
  blackholeDone: () => ['Brawo! Policzyłaś kamyki!'],
  saturnStart: () => ['Jesteśmy przy Saturnie! Pierścienie się rozsypały. Pomożesz je naprawić?'],
  saturnNamed: (kind) => [SATURN[kind].name, SATURN[kind].ring],
  saturnWhich: () => ['Lód czy skała? Gdzie to pasuje?'],
  saturnWhichBoth: () => ['Lód czy skała? Duży czy mały?'],
  saturnHint: (kind) => [SATURN[kind].name, SATURN[kind].ring],
  saturnHintBoth: (kind, size) => [SATURN[kind][size]],
  saturnRight: (kind) => [SATURN[kind].right],
  saturnDone: () => ['Brawo! Pierścienie Saturna są naprawione!'],
  mercuryStart: () => ['Jesteśmy na Merkurym!', 'Merkury jest najbliżej Słońca.', 'To najmniejsza planeta.'],
  mercuryStayAsk: () => ['Ile jest kraterów?'],
  mercuryRight: (n) => [`Tak! ${cap(NUM[n])} ${craterWord(n)}!`],
  mercuryWrong: () => ['Popatrz jeszcze raz.'],
  mercuryDone: () => ['Brawo! Policzyłaś kratery na Merkurym!'],
  venusStart: () => ['Jesteśmy przy Wenus! Wenus to najgorętsza planeta. Jest cała w chmurach.'],
  venusOpen: () => ['Chmury się rozsuwają!'],
  venusAsk: () => ['Jaki to kształt?'],
  venusRight: (s) => [`To jest ${SHAPE[s]}!`],
  venusDone: () => ['Brawo! Znalazłaś wszystkie kształty w chmurach Wenus!'],
  jupiterStart: () => ['Jesteśmy przy Jowiszu! To największa planeta. Pomalujemy jej paski!'],
  jupiterWhich: () => ['Który kolor teraz?'],
  jupiterGap: () => ['Którego paska brakuje?'],
  jupiterHelp: (row, gap) => [`${stripeWords(row.slice(0, gap)).join(', ')}, i...?`],
  jupiterRow: (row) => [`${stripeWords(row).join(', ')}!`],
  jupiterTryAgain: () => ['Ojej! Spróbuj jeszcze raz.'],
  jupiterBigger: () => ['Która jest większa?'],
  jupiterSmaller: () => ['Która jest mniejsza?'],
  jupiterBig: (big) => [big === 'sun' ? 'Słońce jest dużo większe od Ziemi!' : 'Jowisz jest dużo większy od Ziemi!'],
  jupiterSmall: () => ['Ziemia jest dużo mniejsza!'],
  jupiterSpot: () => ['Czerwona plama to wielka burza.'],
  jupiterDone: () => ['Brawo! Jowisz ma piękne paski!'],
  oneMore: () => [`Jeszcze tylko jedno, ${voc}!`],
  // Pup Delivery: first sounds
  deliveryStart: () => [`Poczta! ${pup} roznosi paczki!`],
  startsWith: (l) => [`Co zaczyna się na literę ${L(l)}?`],
  startsWithSound: (l) => [`Co zaczyna się na ${ph(l)}?`],
  whichBox: (w) => [`Do której skrzynki pójdzie ${w}?`], // w: one of the letter's picture words
  foundWord: (w) => [`${cap(w)}!`], // the picture she found, said back after "Tak!"
  // Pup Picnic: more, less, the same
  picnicStart: () => [`Piknik! ${pup} jest głodny!`],
  askMore: () => ['Gdzie jest więcej smakołyków?'],
  askLess: () => ['Gdzie jest mniej smakołyków?'],
  kittenTummy: () => ['Kotek ma mały brzuszek!'], // (before askLess: why the smaller pile)
  askSame: () => [`Gdzie jest tyle samo, co u ${pupGen}?`],
  yesMore: () => ['Tak! Tu jest więcej!'],
  yesLess: () => ['Tak! Tu jest mniej!'],
  yesSame: () => ['Tak! Tyle samo!'],
  noMore: () => ['Nie, tu jest więcej.'],
  noLess: () => ['Nie, tu jest mniej.'],
  lookCarefully: () => ['Popatrz uważnie!'],
  // Adventure Bay changes (said the first time the hub shows them), by reward type (adventure/world.js REWARDS)
  worldNew: (type) => (WORLD_LINES[type] ? [WORLD_LINES[type]] : []),
  season: (season, day) => [SEASON_LINES[season][day % 2]],
  // the island's question: a riddle with one living thing for its answer
  riddle: () => ['Mam zagadkę!'],
  islandAsk: (kind, season) => [(season === 'winter' && WINTER_QUESTIONS[kind]) || ISLAND_QUESTIONS[kind]],
  // the letter garden: a letter she has come to know
  gardenNear: () => ['To literki, które już znasz!', 'Dotknij kwiatka!'],
  gardenNew: (letters) => (letters.length > 1 ? ['Zobacz! W ogródku urosły nowe kwiatki!'] : ['Zobacz! W ogródku urósł nowy kwiatek!', ...T.letterLike(letters[0])]),
  // hub events: little stories that point at a place
  eventKitten: () => ['Ojej! Kotek potrzebuje pomocy! Dotknij kotka!'],
  eventBalloons: () => ['Ojej! Baloniki uciekają! Dotknij balonika!'],
  eventAlarm: () => ['Alarm w Bazie! Psi Patrol, do akcji! Dotknij Bazy!'],
  // (the other places: what she sees there, then the usual invitation)
  ...Object.fromEntries(Object.entries(STORY_LINES).map(([line, [place, text]]) => [line, () => [text, `Może ${PLACE_TO[place]}?`, 'Dotknij gwiazdki!']])),
  restTime: () => [`Super się bawiliśmy, ${voc}! Teraz czas na odpoczynek. Psi Patrol dziękuje!`],
  tapGirl: () => [`To ${kid}!`, `Cześć, ${voc}!`, `${kid} i ${pup}, gotowi do akcji!`],
  tapPup: () => ['Hau, hau!', `${pup} rusza do akcji!`, 'Gotowy do akcji!'],
  go: (kind) => [PLACE_LINES[kind]],

  // end of every mission: the place's line (its own, or this one), then reward(), then the celebration asks againOr…
  done: () => [`Udało się, ${voc}! Misja zakończona!`],
  reward: (gained, badgeNew) => [REWARD[Math.min(gained, REWARD.length - 1)]?.[badgeNew ? 1 : 0]].filter(Boolean),

  // shared "wrong answer" feedback
  no: () => [NO[Math.floor(Math.random() * NO.length)]],
  noLookalike: (l) => [`Nie, to ${L(l)}.`],
  yesStep: () => [YES_STEP[Math.floor(Math.random() * YES_STEP.length)]],
  here: () => ['Tutaj!'], // the answer is pulsing (the last step of help)
  whereLetter: (l) => [`Gdzie jest ${L(l)}?`],
  findLetter: (l) => [`Znajdź ${L(l)}!`],
  whereNumber: (n) => [`Gdzie jest numer ${NUM[n]}?`],
  letter: (l) => [`${L(l)}!`],

  // Kitty Park
  kittyFound: (l, w = word(l)) => [`Znalazłaś kotka! ${L(l)} jak ${w}!`],
  // Kitty Park V2: how each level asks
  kittyHid: () => ['Kotek się schował!'],
  kittyMatch: () => ['Kotek schował się za taką literką! Znajdź taką samą!'],
  findSame: () => ['Znajdź taką samą literkę!'],
  whichSound: (l) => [`Która literka robi: ${ph(l)}?`],
  soundLike: (l, w = word(l)) => [`${cap(ph(l))}… jak ${w}!`],
  soundIs: (l) => [`${cap(ph(l))}… to ${L(l)}!`],
  kittensPlay: () => [`Uratowałaś wszystkie kotki, ${voc}! Teraz bawią się razem!`], // (the end: they play in a ring)

  // Balloon Hill
  balloonAsk: (l) => [`Przebij balony z literą ${L(l)}! Ile ich znajdziesz?`],

  // Comet Catch
  cometStart: () => ['Komety lecą! Kometa to kula lodu i pyłu.'],
  cometAsk: (l) => [`Złap komety z literą ${L(l)}!`],
  cometRoundDone: () => ['Mamy wszystkie!'],
  cometDone: () => ['Brawo! Złapałaś wszystkie komety!'],
  cometFact: () => ['Ogon komety rośnie blisko Słońca.'],

  // Name Train
  spellStart: (w) => [`Ułóżmy słowo ${sayWord(w)}! Znajdź ${L(w[0])}!`],
  spellNext: (l) => [`Teraz ${L(l)}!`],
  spellWord: (w) => [`${sayWord(w)}!`],
  syllable: (s) => [`${syl(s)}!`], // the finale claps the word: "Zo!" "Sia!" then "Zosia!"
  // what a finished word turns into (Name Train): her name, a thing, or a kiss for whoever it is (whose: "mamy")
  wordPicture: (w, whose) => ({ KOT: ['Kot mówi: miau!'], DOM: ['Dom! Tu mieszkamy!'] })[w]
    || (w === CONFIG.childName.toUpperCase() ? [`To ty, ${voc}! Twoje imię!`] : whose ? [`Buziaczek dla ${whose}!`] : []),
  // Name Train V2
  wordStart: (w) => [`Ułóżmy słowo ${sayWord(w)}! Pierwsza literka!`],
  whichNow: () => ['Która teraz?'], // (word mode: the next wagon glows)
  lookAtWord: () => ['Popatrz na słowo!'],
  missingAsk: (w, gaps) => [`Pociąg wiezie słowo ${sayWord(w)}. ${gaps > 1 ? 'Których literek' : 'Której literki'} brakuje?`],
  whichMissing: () => ['Której literki brakuje?'],
  // Name Train syllables (GAME.md levels 10 to 12): the word built from whole syllables, asked by SYLLABLE_ROWS
  syllableStart: (w, s) => [`Ułóżmy słowo ${sayWord(w)}! Znajdź ${syl(s)}!`],
  syllableNext: (s) => [`Teraz ${syl(s)}!`],
  syllableHear: (w, s) => [`Pociąg wiezie słowo ${sayWord(w)}. Dołóż ${syl(s)}!`],
  buildStart: (w) => [`Ułóżmy słowo ${sayWord(w)} z kawałków!`],
  buildNext: (before) => [`${syl(before)}… i co dalej?`],
  // Name Train "whose": find the train with her name (whose: the name as in "pociąg Zosi")
  trainsCame: () => ['Przyjechały pociągi!'],
  whoseAsk: (whose) => [`Który pociąg jest ${whose}?`],
  whoseIs: (whose) => [`To pociąg ${whose}!`],

  yes: () => ['Tak!'],
  letterLike: (l, w = word(l)) => [`${L(l)} jak ${w}!`],
  howManyShort: () => ['Ile smakołyków?'],
  tapTheBox: () => ['Dotknij pudełka!'],
  countTogether: () => ['Policzmy razem!'],

  // Cone Road
  conesFirst: (n) => [`Ojej! Pachołki na drodze! Dotknij pachołka z numerem ${NUM[n]}!`],
  conesMore: (n) => [`Więcej pachołków! Dotknij numeru ${NUM[n]}!`],
  conesWhich: (n, first) => [...(first ? ['Ojej! Pachołki na drodze!'] : []), `Który pachołek ma ${dotsAcc(n)}?`],
  conesDots: (first) => [first ? 'Ojej! Pachołki na drodze! Policz kropki i znajdź ten numer!' : 'Policz kropki! Który to numer?'],
  countDots: () => ['Policz kropki!'], // (the clue: the dots light up one by one)
  conesGoal: () => ['Kotek czeka na końcu drogi!'],
  conesSaved: () => ['Droga wolna! Uratowałaś kotka!'],

  // The Mars Rover
  marsStart: () => ['Jesteśmy na Marsie! Mars jest czerwony jak rdza. Pojedziemy łazikiem!'],
  marsAsk: (n) => [`Jedziemy do kamienia z numerem ${NUM[n]}!`],
  marsDots: () => ['Policz kropki! Do którego kamienia jedziemy?'],
  marsRepeat: (n) => [`Gdzie jest numer ${NUM[n]}?`],
  marsRight: () => ['Brawo! Łazik dojechał!'],
  marsDone: () => ['Brawo! Łazik zbadał wszystkie kamienie!'],
  marsFact: () => ['Mars ma dwa małe księżyce.'],
  dots: (n) => [`${cap(NUM_F[n])} ${n === 1 ? 'kropka' : n <= 4 ? 'kropki' : 'kropek'}!`],

  // River
  riverFirst: () => [`Pomóż ${dat} przejść przez rzekę! Dotknij numeru jeden!`],
  riverAgain: () => ['Nowa rzeka! Zacznij od numeru jeden!'],
  riverNext: (n) => [`Teraz numer ${NUM[n]}!`],
  riverDone: (n) => [`Udało się! Policzyłaś do ${NUM_GEN[n]}!`],
  riverCounted: (n) => [`Policzyłaś do ${NUM_GEN[n]}!`], // (the last river: the badge says "Udało się!")
  riverWhatNext: () => ['A teraz? Co jest dalej?'],
  riverOn: (n) => [RIVER_ON[n % RIVER_ON.length]], // after the first "what comes next?" of a river
  riverAfter: (n) => [`${cap(NUM[n])}… i co dalej?`],
  riverMissing: () => ['Ojej! Brakuje jednego kamienia! Który numer pasuje?'],
  whichFits: () => ['Który numer pasuje?'],
  riverFirstNext: () => [`Pomóż ${dat} przejść przez rzekę! Zacznij od jedynki, a potem po kolei!`],

  // Treat House
  treatsDone: (n) => [`${cap(NUM[n])} ${treats(n)}!`],
  yum: () => ['Mniam, mniam! Dziękuję!'],

  // The Lookout (Baza): elevator + slide
  finaleStart: () => ['Alarm w Bazie! Szybko, wsiadamy do windy!'],
  finaleDone: () => [`Hura! Psi Patrol uratował dzień! Brawo, ${voc}!`],
  liftPress: (n) => [`Wciśnij guzik z numerem ${NUM[n]}!`],
  liftArrived: (n) => [`Piętro numer ${NUM[n]}!`],
  // at the end, up to the slide (with one kitten, or already up there)
  liftTop: () => ['Jedziemy na samą górę! Psi Patrol, gotowi do akcji!'],
  liftAtTop: () => ['Jesteśmy na samej górze! Psi Patrol, gotowi do akcji!'],
  // the Lookout's lost kittens: one waits on a floor each ride, and they all come down the slide at the end
  kittensStart: () => ['Kotki zgubiły się w Bazie!'],
  kittenAt: (n) => [`Kotek czeka na piętrze ${NUM[n]}! Wciśnij ${NUM[n]}!`],
  kittenWhere: () => ['Na którym piętrze czeka kotek? Wciśnij ten numer!'],
  whichFloor: () => ['Które piętro?'],
  kittenLook: () => ['Zobacz numer obok kotka!'],
  kittenIn: () => ['Hop! Kotek wsiada do windy!', 'Miau! Kotek jest z nami!', 'Hop! Jedziemy razem!'], // (variants: the scene picks one)
  kittensAll: () => ['Wszystkie kotki są z nami! Jedziemy na samą górę!'],
  kittensAllTop: () => ['Wszystkie kotki są z nami! Jesteśmy na samej górze!'],
  // relative rides: one floor up or down from where we are
  liftHere: (n) => [`Jesteśmy na piętrze ${NUM[n]}.`],
  kittenNext: (up) => [`Kotek czeka jedno piętro ${up ? 'wyżej' : 'niżej'}!`],
  oneFloor: (up) => [`Jedno piętro ${up ? 'wyżej' : 'niżej'}!`],
  // dice rides: the die says how many floors up; she finds the floor that lands on
  diceTap: () => ['Dotknij kostki!'],
  diceUp: (d) => [`${cap(nFloors(d))} w górę! Na które piętro?`],
  diceCount: () => ['Policz piętra!'],
  slide: () => ['A teraz zjeżdżalnia! Juhuuu!'],
  howMany: () => [`Ile smakołyków ma ${pup}? Policz i dotknij numeru!`],
  giveThenTap: (n) => [`Daj ${pupDat} ${NUM[n]} ${treats(n)}, a potem dotknij ${pupGen}!`],
  tapPupWhenDone: () => [`Gotowe? Dotknij ${pupGen}!`],
  treatsGive: (n) => [`${pup} jest głodny! Daj mu ${NUM[n]} ${treats(n)}!`],
  dragTreat: () => [`Przesuń smakołyk do ${pupGen}!`],
  tapTreat: () => ['Dotknij smakołyka!'], // (the clue: a tap is enough, it hops over by itself)
  tooManyBack: (k) => [`Oj, za dużo! Oddaję ${NUM[k]} ${treats(k)}.`], // (the extra ones hop back: as many as it says)
  tooManyAll: () => ['Oj, za dużo! Oddaję wszystkie smakołyki.'], // (flash, hidden: every one hops back, so the tray does not show the number)
  nowRight: () => [`Teraz dobrze? Dotknij ${pupGen}!`],
  tooFew: () => ['Za mało! Jeszcze!'],
  // Treat House "share": everyone gets one
  shareStart: (n) => [`${pup} i ${n === 2 ? 'kotek' : 'kotki'} są głodne! Każdy dostaje jeden smakołyk!`], // (animals: the non-personal plural)
  shareRule: () => ['Każdy dostaje jeden smakołyk!'],
  shareWho: () => ['Kto jeszcze nie ma smakołyka?'],
  shareHasOne: () => ['Nie, ten już ma!'],
  shareDone: () => ['Każdy ma jeden!'],
  shareYum: () => ['Mniam, mniam! Dziękujemy!'],

  // The Garage: the cruiser's door (shapes), the flags (patterns), the blocks (sorting)
  doorBroken: () => ['Ojej! Drzwi radiowozu są zepsute!'],
  shapeFits: () => ['Który kształt pasuje?'],
  shape: (s) => [`${cap(SHAPE[s])}!`],
  whereShape: (s) => [`Gdzie jest ${SHAPE[s]}?`],
  shapeClue: (s) => [SHAPE_CLUE[s]],
  noShape: (s) => [`Nie, to ${SHAPE[s]}.`],
  shapeLast: (s) => [`I ${SHAPE[s]}!`],
  doorFixed: () => ['Drzwi naprawione!'],
  flagsStart: () => ['Wieszamy flagi!'],
  flagNext: () => ['Jaka flaga teraz?'],
  flagGap: () => ['Jakiej flagi brakuje?'],
  flag: (c) => [`${cap(COLOUR[c][1])}!`],
  noFlag: (c) => [`Nie, ta jest ${COLOUR[c][1]}.`],
  blocksStart: () => ['Sprzątamy klocki!'],
  block: (rule, v) => [`${cap(sorted(rule, v)[0])} klocek!`],
  whichBasket: () => ['Do którego koszyka?'],
  into: (rule, v) => [`${cap(sorted(rule, v)[0])} do ${sorted(rule, v).at(-1)}!`],
  noBasket: (rule, v) => [`Nie, ten koszyk jest ${sorted(rule, v)[0]}.`],
  sortSwitch: () => ['Teraz duże i małe!', 'Duży do dużego, mały do małego!'],
  tidied: () => ['Posprzątane!'],
  // Treat House "flash" and "hidden": give Chase as many as are under the bowl
  flashStart: () => ['Szybkie oko! Patrz!'],
  flashAsk: () => ['Ile było?'],
  hiddenMore: () => ['I jeszcze jeden!'],
  hiddenAsk: () => ['Ile jest pod miską?'],
  sameForPup: () => [`Daj ${pupDat} tyle samo!`],
  lookAgain: () => ['Patrz jeszcze raz!'],
  checkBowl: () => ['Sprawdzamy!'],
  same: () => ['Tyle samo!'],
};

/**
 * What a Pup Delivery round says, by how it names the letter. A round's question, clue and praise come from one row, so
 * a letter's name never meets its sound. `name`: asked by the letter's name, praised with the picture's word.
 * `sound`: asked by the held sound (letterRow gives letters that have none the `name` row). `written`: asked by the
 * picture's word, the letter is written on the mailbox and named as the parcel is posted.
 * Each line takes the round's letter and the picture's word.
 */
export const LETTER_ROWS = {
  name: { ask: (l) => T.startsWith(l), hint: (l, w) => T.letterLike(l, w), praise: (l, w) => [...T.yes(), ...T.foundWord(w)] },
  sound: { ask: (l) => T.startsWithSound(l), hint: (l, w) => T.soundLike(l, w), praise: (l, w) => [...T.yes(), ...T.foundWord(w)] },
  written: { ask: (l, w) => T.whichBox(w), hint: (l, w) => T.letterLike(l, w), praise: (l, w) => [pick(PRAISE), ...T.letterLike(l, w)] },
};
export const letterRow = (kind, l) => LETTER_ROWS[kind === 'sound' && !PHON[l.toUpperCase()] ? 'name' : kind];

/**
 * What a syllable train round asks, by task kind (the Name Train's mode). `ask` is a round's first question, `next` a
 * later one, once `before` went on the train. Each line takes the word and the syllable asked.
 */
export const SYLLABLE_ROWS = {
  match: { ask: (w, s) => T.syllableStart(w, s), next: (w, s) => T.syllableNext(s) },
  hear: { ask: (w, s) => T.syllableHear(w, s), next: (w, s) => T.syllableHear(w, s) },
  build: { ask: (w) => T.buildStart(w), next: (w, s, before) => T.buildNext(before) },
};

/** What Chase says in the two games of looking, the Telescope and the Binoculars. called: what a place she taps is. */
export const LOOK_LINES = {
  telescope: {
    start: T.telescopeStart, match: T.telescopeMatch, name: T.telescopeName, feature: T.telescopeFeature, order: T.telescopeOrder,
    right: T.telescopeRight, fact: T.telescopeFact, done: T.telescopeDone, called: (kind) => SPACE_FACTS[kind].slice(0, 1),
  },
  binoculars: {
    start: T.binocularsStart, match: T.telescopeMatch, name: T.binocularsName, feature: T.binocularsFeature,
    right: (kind) => [...T.yes(), ...T.binocularsThis(kind)], fact: T.binocularsFact, done: T.binocularsDone, called: T.binocularsThis,
  },
};

/**
 * Every segment the game can say, for the clip generator. Derived from the level data (GAME.md),
 * so adding words, letters, floors or levels there automatically adds what needs recording.
 */
export function allSegments(levels, allLetters) {
  const words = [...new Set(levels.name.flatMap((l) => l.words))];
  const letters = new Set(allLetters);
  const nums = Array.from({ length: 10 }, (_, i) => i + 1);
  const floors = Math.max(...levels.lookout.map((l) => l.max));
  const out = [];
  const add = (segs) => out.push(...segs);
  const lookout = (mode) => levels.lookout.filter((l) => l.mode === mode);
  nums.slice(0, floors).forEach((n) => { add(T.liftPress(n)); add(T.liftArrived(n)); add(T.kittenAt(n)); });
  nums.slice(0, Math.max(0, ...lookout('relative').map((l) => l.max))).forEach((n) => add(T.liftHere(n)));
  nums.slice(0, Math.max(0, ...lookout('dice').map((l) => l.dice[1]))).forEach((d) => add(T.diceUp(d)));
  [true, false].forEach((up) => { add(T.kittenNext(up)); add(T.oneFloor(up)); });
  [T.liftAtTop, T.whichFloor, T.kittensAllTop, T.diceTap, T.diceCount].forEach((f) => add(f()));
  nums.forEach((n) => { add(T.dots(n)); add(T.giveThenTap(n)); add(T.number(n)); add(T.whereNumber(n)); add(T.conesFirst(n)); add(T.conesMore(n)); add(T.conesWhich(n, true)); add(T.conesWhich(n, false)); add(T.riverNext(n)); add(T.riverDone(n)); add(T.treatsGive(n)); add(T.treatsDone(n)); });
  [2, 3, 4].forEach((n) => add(T.shareStart(n)));
  // the River: "Policzyłaś do pięciu!" for every river length, "Trzy… i co dalej?" for every stone but the last
  const riverN = Math.max(...levels.stones.map((l) => l.n));
  nums.slice(1, riverN).forEach((n) => { add(T.riverCounted(n)); add(T.riverAfter(n - 1)); });
  [1, 2, 3].forEach((k) => add(T.tooManyBack(k))); // (Treat House: at most three extra treats from the pile)
  add(T.tooManyAll());
  PRAISE.forEach((_, i) => add(T.praise(i)));
  letters.forEach((l) => { add(T.noLookalike(l)); add(T.whereLetter(l)); add(T.findLetter(l)); add(T.letter(l)); add(T.balloonAsk(l)); add(T.cometAsk(l)); add(T.spellNext(l)); });
  // every word a grown-up can pick for a letter (#parent) is recorded, so the voice never changes
  letters.forEach((l) => wordChoices(l).forEach(([w]) => { add(T.letterLike(l, w)); add(T.kittyFound(l, w)); }));
  // letter sounds, for Kitty Park levels that ask "Która literka robi: mmm?"
  const sounds = new Set(levels.letters.filter((l) => l.ask === 'sound').flatMap((l) => [...l.pool]));
  sounds.forEach((l) => { add(T.whichSound(l)); add(T.soundIs(l)); wordChoices(l).forEach(([w]) => add(T.soundLike(l, w))); });
  // Pup Delivery: every letter its levels can ask, by name (a gentler run asks any level that way) and at the mailboxes
  new Set((levels.delivery || []).flatMap((l) => [...l.pool])).forEach((l) => (WORDS[l] || []).forEach(([w]) => {
    [LETTER_ROWS.name, LETTER_ROWS.written].forEach((row) => { add(row.ask(l, w)); add(row.hint(l, w)); add(row.praise(l, w)); });
  }));
  // Name Train: each row's words, their syllables, and whose they are; letters only names use (Y) get the train's lines
  new Set(words.join('')).forEach((l) => { if (!letters.has(l)) { add(T.letter(l)); add(T.findLetter(l)); add(T.spellNext(l)); } });
  levels.name.forEach((row) => row.words.forEach((w) => {
    if (row.mode === 'whose') { if (row.whose[w]) { add(T.whoseAsk(row.whose[w])); add(T.whoseIs(row.whose[w])); } return; }
    const parts = row.syllables[w];
    if (SYLLABLE_ROWS[row.mode]) {
      const asks = (mode) => parts.forEach((s, i) => add(i === 0 || mode === 'hear' ? SYLLABLE_ROWS[mode].ask(w, s) : SYLLABLE_ROWS[mode].next(w, s, parts[i - 1])));
      new Set([row.mode, 'match']).forEach(asks); // (a gentler run asks as match does)
      parts.forEach((s) => add(SYLLABLE_ROWS.match.next(w, s))); // (the example asks for any piece this way)
    } else if (row.mode === 'missing') add(T.missingAsk(w, gapCount(w, row.gaps)));
    else add([...T.spellStart(w), ...(row.mode === 'word' ? T.wordStart(w) : [])]); // (a gentler run of the others is ghost)
    add(T.spellWord(w)); add(T.wordPicture(w, row.whose[w]));
    parts.forEach((s) => add(T.syllable(s)));
  }));
  Object.keys(PLACE_LINES).forEach((k) => { add(T.go(k)); add(T.suggest(k)); });
  REWARD.forEach((_, gained) => [false, true].forEach((badgeNew) => add(T.reward(gained, badgeNew))));
  [T.greet, T.hubAgain, T.hubBack, T.tapStar, T.playOn, T.goodnight, T.nightSky, T.asleep, T.againOrIsland, T.tapGirl, T.tapPup, T.done, T.riverFirst, T.riverAgain, T.yum, T.yes, T.countTogether,
    T.riverWhatNext, T.riverFirstNext, T.howMany, T.tapPupWhenDone, T.nowRight, T.tooFew, T.liftTop, T.slide, T.tapTreat, T.shareRule, T.shareWho, T.shareHasOne, T.shareDone, T.shareYum, T.flashStart, T.flashAsk, T.hiddenMore, T.hiddenAsk, T.sameForPup, T.lookAgain, T.checkBowl, T.same, T.kittensStart, T.kittenWhere, T.kittenLook, T.kittenIn, T.kittensAll,
    T.howManyShort, T.tapTheBox, T.finaleCall, T.sessionDone, T.oneMore, T.restTime,
    T.eventKitten, T.eventBalloons, T.eventAlarm, T.finaleStart, T.finaleDone, T.kittyHid, T.kittyMatch, T.findSame, T.kittensPlay, T.whichNow, T.lookAtWord, T.trainsCame, T.whichMissing, T.dragTreat, T.riverMissing, T.whichFits,
    T.deliveryStart, T.picnicStart, T.askMore, T.askLess, T.kittenTummy, T.askSame, T.yesMore, T.yesLess, T.yesSame, T.noMore, T.noLess, T.lookCarefully, T.here].forEach((f) => add(f()));
  [...NO, ...YES_STEP, ...RIVER_ON, ...Object.values(WORLD_LINES)].forEach((line) => add([line]));
  Object.keys(HOME_TASKS).forEach((k) => add(T.homeTask(k)));
  Object.keys(STORY_LINES).forEach((line) => add(T[line]()));
  add(T.gardenNear()); add(T.gardenNew(['A'])); add(T.gardenNew(['A', 'B']));
  add(Object.values(SEASON_LINES).flat()); add(Object.values(WINTER_FACTS));
  add(T.riddle()); [ISLAND_QUESTIONS, WINTER_QUESTIONS].forEach((lines) => add(Object.values(lines)));
  add(T.conesDots(true)); add(T.conesDots(false)); add(T.countDots()); add(T.conesGoal()); add(T.conesSaved());
  const marsMax = Math.max(...levels.mars.map((l) => l.max));
  nums.slice(0, marsMax).forEach((n) => { add(T.marsAsk(n)); add(T.marsRepeat(n)); });
  [T.marsStart, T.marsDots, T.marsRight, T.marsDone, T.marsFact].forEach((f) => add(f()));
  // the Garage
  Object.keys(SHAPE).filter((sh) => sh !== 'heart').forEach((sh) => { add(T.shape(sh)); add(T.whereShape(sh)); add(T.shapeClue(sh)); add(T.noShape(sh)); add(T.shapeLast(sh)); });
  Object.keys(COLOUR).forEach((c) => { add(T.flag(c)); add(T.noFlag(c)); add(T.block('colour', c)); add(T.into('colour', c)); add(T.noBasket('colour', c)); });
  Object.keys(SIZE).forEach((sz) => { add(T.block('size', sz)); add(T.into('size', sz)); add(T.noBasket('size', sz)); });
  [T.doorBroken, T.shapeFits, T.doorFixed, T.flagsStart, T.flagNext, T.flagGap, T.blocksStart, T.whichBasket, T.sortSwitch, T.tidied].forEach((f) => add(f()));
  add(Object.values(SPACE_LINES).flat());
  add(Object.values(SPACE_INVITE).flat());
  add(Object.values(SPACE_TO));
  add(Object.values(SPACE_FACTS).flat());
  add(Object.values(PLANET_ORDER_LINES));
  add([PLANET_CHANT]);
  add(Object.values(SEA_LINES).flat());
  add(Object.values(SEA_INVITE).flat());
  add(Object.values(SEA_TO));
  add(Object.values(SEA_FACTS).flat());
  nums.slice(0, 9).forEach((n) => { add(T.moonJump(n)); add(T.moonJumpShort(n)); });
  [T.againOrSpace, T.againOrSea, T.moonStart, T.moonHelp, T.moonFlag, T.moonTooFew, T.moonTooMany, T.moonWatch, T.moonHowMany, T.moonFact, T.moonDone, T.cometStart, T.cometRoundDone, T.cometDone, T.cometFact].forEach((f) => add(f()));
  SHALLOWS_THINGS.forEach((thing) => { add(T.shallowsThing(thing)); add(T.shallowsLook(thing)); add(T.shallowsSurprise(thing)); });
  [T.shallowsStart, T.shallowsDrop, T.shallowsAsk, T.shallowsWhere, T.shallowsDone].forEach((f) => add(f()));
  nums.slice(0, 5).forEach((n) => add(T.lighthouseMake(n)));
  [T.lighthouseStart, T.lighthouseWhy, T.lighthouseEach, T.lighthouseHowMany, T.lighthouseMore, T.lighthouseDoneTap, T.lighthouseHome, T.lighthouseTooFew, T.lighthouseTooMany, T.lighthouseCountHelp, T.lighthouseDone].forEach((f) => add(f()));
  Object.keys(REEF_PLACES).forEach((key) => {
    const [word, on] = key.split(':');
    Object.keys(REEF_ANIMALS).forEach((animal) => {
      add(T.reefAsk(animal, word, on));
      add(T.reefRight(animal, word, on));
      add(T.reefPlaceAsk(animal, word, on));
    });
  });
  REEF_FACTS.forEach((_, i) => add(T.reefStart(i)));
  [T.reefPlaceLook, T.reefDone].forEach((f) => add(f()));
  BOATS.forEach((boat) => {
    add(T.portName(boat.word));
    add(T.spellWord(boat.word)); // (each boat says its name: "Foka!")
    boat.syllables.forEach((s) => add(T.syllable(s)));
  });
  [1, 2, 3].forEach((n) => { add(T.portWhich(n)); add(T.portHas(n)); add(T.portRight(n)); });
  [T.portStart, T.portToot, T.portDone, T.portTooFew, T.portTooMany, T.portHelp, T.portSuccess, T.portFinished].forEach((f) => add(f()));
  levels.stars.forEach(({ stars: [lo, hi], order }) => {
    if (order !== 'up') add(T.starsRule(order));
    STAR_COUNTS.filter((count) => count >= lo && count <= hi).forEach((count) => {
      const seq = numerals(order, count);
      seq.slice(1).forEach((n, i) => { add(T.starsAsk(seq.slice(0, i + 1), order)); add(T.starsHelp(n)); });
    });
  });
  Object.keys(STAR_PICTURE_LINES).forEach((id) => add(T.starsPicture(id)));
  [T.starsStart, T.starsDone].forEach((f) => add(f()));
  new Set(levels.pluto.flatMap((l) => l.shapes)).forEach((shape) => { add(T.plutoAsk(shape)); add(T.plutoRight(shape)); });
  [T.plutoStart, T.plutoDone].forEach((f) => add(f()));
  nums.forEach((n) => { add(T.blackholeDrop(n)); add(T.blackholeDropShort(n)); });
  nums.slice(0, Math.max(0, ...levels.blackhole.map((l) => l.fall?.[1] ?? 0))).forEach((k) => add(T.blackholeFell(k)));
  [T.blackholeStart, T.blackholeHelp, T.blackholeGlow, T.blackholeButton, T.blackholeTooFew, T.blackholeTooMany, T.blackholeLeft, T.blackholeDone].forEach((f) => add(f()));
  Object.keys(SATURN).forEach((kind) => { add(T.saturnNamed(kind)); add(T.saturnHint(kind)); add(T.saturnRight(kind)); });
  if (levels.saturn.some((l) => l.sort === 'both')) { add(T.saturnWhichBoth()); Object.keys(SATURN).forEach((kind) => ['big', 'small'].forEach((size) => add(T.saturnHintBoth(kind, size)))); }
  [T.saturnStart, T.saturnWhich, T.saturnDone].forEach((f) => add(f()));
  nums.slice(0, 6).forEach((n) => add(T.mercuryRight(n)));
  [T.mercuryStart, T.mercuryStayAsk, T.mercuryWrong, T.mercuryDone].forEach((f) => add(f()));
  Object.keys(SHAPE).forEach((sh) => { add(T.venusRight(sh)); });
  [T.venusStart, T.venusOpen, T.venusAsk, T.venusDone].forEach((f) => add(f()));
  [T.telescopeStart, T.telescopeMatch, T.telescopeDone].forEach((f) => add(f()));
  Object.keys(TELESCOPE_NAMES).forEach((kind) => { add(T.telescopeName(kind)); add(T.telescopeRight(kind)); });
  Object.keys(TELESCOPE_FEATURES).forEach((kind) => add(T.telescopeFeature(kind)));
  Object.keys(TELESCOPE_AFTER).forEach((kind) => add(T.telescopeOrder(kind)));
  [T.binocularsStart, T.binocularsDone].forEach((f) => add(f()));
  Object.values(ISLAND_FACTS).forEach((lines) => add(lines));
  Object.keys(SEA_THING_NAMES).forEach((kind) => { add(T.binocularsName(kind)); add(T.binocularsThis(kind)); add(T.binocularsFeature(kind)); });
  // Jupiter: every stripe row's repeating stripes, said aloud, and the row up to its blank as a help prefix
  ['AB', 'ABB', 'ABC', 'gap'].flatMap(stripeRows).forEach(({ row, gap }) => {
    add(T.jupiterRow(patternUnit(row)));
    add(T.jupiterHelp(row, gap));
  });
  [T.jupiterStart, T.jupiterWhich, T.jupiterGap, T.jupiterTryAgain, T.jupiterBigger, T.jupiterSmaller, T.jupiterSmall, T.jupiterSpot, T.jupiterDone].forEach((f) => add(f()));
  [T.jupiterBig('jupiter'), T.jupiterBig('sun')].forEach(add);
  return [...new Set(out)];
}
