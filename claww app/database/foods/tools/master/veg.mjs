// Vegetable dishes: each vegetable in the styles of the regions that cook it that way. Grams are one home serving (raw weight).
import { add, g, tsp, oil } from './core.mjs';

// [title, raw ingredient, grams, kind, local names]
const VEG = [
  ['Aloo', 'Potato', 150, 'root', ['batata', 'urulai', 'bangaladumpa', 'urulaikizhangu', 'potato']], ['Gobi', 'Cauliflower', 150, 'flower', ['cauliflower', 'gobhi', 'cauliflower']],
  ['Cabbage', 'Cabbage', 150, 'leaf', ['patta gobi', 'muttakose', 'kosu', 'band gobi']], ['Carrot', 'Carrot', 130, 'root', ['gajar', 'carrot']],
  ['Beans', 'Green beans', 130, 'bean', ['green beans', 'avarakkai']], ['French Beans', 'French beans', 130, 'bean', ['farasbi', 'french beans']],
  ['Matar', 'Green peas, raw', 100, 'bean', ['green peas', 'batani', 'pattani']], ['Palak', 'Spinach', 200, 'leaf', ['keerai', 'palakura', 'soppu', 'spinach']],
  ['Methi', 'Fenugreek leaves', 150, 'leaf', ['menthi kura', 'fenugreek leaves', 'venthaya keerai']], ['Bhindi', 'Okra, bhindi', 150, 'bean', ['okra', 'bendakaya', 'vendakkai', 'bende', 'lady finger']],
  ['Baingan', 'Brinjal, eggplant', 150, 'fruit', ['brinjal', 'eggplant', 'vankaya', 'kathirikai', 'badane']], ['Capsicum', 'Capsicum, green', 130, 'fruit', ['shimla mirch', 'bell pepper', 'donmilagai']],
  ['Beetroot', 'Beetroot', 130, 'root', ['beet', 'chukandar']], ['Mushroom', 'Mushroom', 150, 'fruit', ['kumbh', 'mushrooms']],
  ['Pumpkin', 'Pumpkin', 150, 'gourd', ['kaddu', 'gummadikaya', 'poosanikai', 'sitaphal']], ['Sweet Corn', 'Sweet corn', 100, 'bean', ['corn', 'bhutta']],
  ['Raw Banana', 'Raw banana', 150, 'root', ['kaccha kela', 'aratikaya', 'vazhakkai', 'plantain']], ['Lauki', 'Bottle gourd', 150, 'gourd', ['bottle gourd', 'dosakaya', 'sorakkai', 'sorekayi', 'ghiya', 'doodhi']],
  ['Turai', 'Ridge gourd', 150, 'gourd', ['ridge gourd', 'beerakaya', 'peerkangai', 'heerekayi', 'tori']], ['Karela', 'Bitter gourd', 120, 'gourd', ['bitter gourd', 'kakarakaya', 'pavakkai', 'hagalakayi']],
  ['Tindora', 'Ivy gourd', 120, 'gourd', ['ivy gourd', 'dondakaya', 'kovakkai', 'tendli']], ['Ash Gourd', 'Ash gourd', 150, 'gourd', ['petha', 'boodida gummadikaya', 'poosani', 'kumbalanga']],
  ['Broccoli', 'Broccoli', 130, 'flower', ['broccoli']], ['Zucchini', 'Zucchini', 150, 'gourd', ['zucchini']], ['Soya Chunks', 'Soya chunks, dry', 40, 'protein', ['soya', 'meal maker', 'nutrela']],
  ['Tofu', 'Tofu, firm', 100, 'protein', ['bean curd']], ['Jackfruit', 'Jackfruit', 150, 'root', ['kathal', 'panasa', 'chakka', 'halasu']],
  ['Yam', 'Yam, elephant foot', 130, 'root', ['suran', 'kanda gadda', 'senai kizhangu', 'chena', 'elephant foot yam']], ['Arbi', 'Colocasia, taro', 130, 'root', ['colocasia', 'chamadumpa', 'seppankizhangu', 'chembu']],
  ['Tapioca', 'Cassava, tapioca', 150, 'root', ['kappa', 'maravalli', 'cassava', 'mogu']], ['Turnip', 'Turnip', 130, 'root', ['shalgam', 'turnip']],
  ['Drumstick Leaves', 'Drumstick leaves', 100, 'leaf', ['moringa', 'munagaku', 'murungai keerai', 'sahjan']], ['Radish', 'Radish', 120, 'root', ['mooli', 'mullangi', 'mullangi']],
  ['Sweet Potato', 'Sweet potato', 150, 'root', ['shakarkandi', 'chilagada dumpa', 'genasu']], ['Mixed Veg', 'Mixed vegetables, frozen cooked', 160, 'mixed', ['mix veg', 'mixed vegetables', 'vegetable curry']],
];

const LANG = {
  te: 'bangaladumpa kosu palakura menthi kura bendakaya vankaya gummadikaya aratikaya dosakaya beerakaya kakarakaya dondakaya boodida gummadikaya chamadumpa munagaku chilagada dumpa panasa kanda gadda mullangi',
  ta: 'urulai urulaikizhangu avarakkai pattani keerai venthaya vendakkai kathirikai poosanikai vazhakkai sorakkai peerkangai pavakkai kovakkai poosani murungai senai seppankizhangu maravalli donmilagai mullangi',
  kn: 'muttakose soppu bende badane sorekayi heerekayi hagalakayi halasu genasu mogu',
  ml: 'chakka chena chembu kappa kumbalanga',
  mr: 'batata',
};
const REGION_LANGS = { andhra: ['te'], telangana: ['te'], tamil: ['ta'], karnataka: ['kn'], kerala: ['ml', 'ta'], south: ['te', 'ta', 'kn', 'ml'], maharashtra: ['mr'], gujarat: ['mr'], goa: ['mr'] };
/** Words of a regional language are aliases only for styles of that region; unlisted words (Hindi, English) are universal. */
function localOk(word, region) {
  const langs = Object.entries(LANG).filter(([, ws]) => ws.split(' ').some((w) => word.toLowerCase().split(' ').includes(w))).map(([l]) => l);
  if (langs.length === 0) return true;
  return langs.some((l) => (REGION_LANGS[region] ?? []).includes(l));
}
const isLeaf = (k) => k === 'leaf';
const isGourd = (k) => k === 'gourd';
const wet = (k) => (k === 'leaf' ? 10 : 0);

/** [name pattern, region, cuisine, kinds allowed (null = all), builder(vegIngredient, gramsOfVeg, kind) -> items, unit grams, extra alias words] */
const STYLES = [
  ['{V} Sabzi', 'north', 'North Indian', null, (v, q, k) => [g(v, q), g('Onion', 40), g('Tomato', 30), tsp(oil('north'), 2), g('Turmeric powder', 1), g('Red chilli powder', 2), g('Salt', 2), g('Water', 40 - wet(k))], ['sabzi', 'sabji']],
  ['{V} Masala', 'north', 'North Indian', null, (v, q) => [g(v, q), g('Onion', 60), g('Tomato', 60), g('Garlic', 3), g('Ginger', 3), tsp(oil('north'), 2), g('Red chilli powder', 2), g('Turmeric powder', 1), g('Salt', 2), g('Water', 80)], ['masala']],
  ['{V} Fry', 'north', 'North Indian', ['root', 'flower', 'bean', 'fruit', 'gourd', 'protein'], (v, q) => [g(v, q), g('Onion', 20), tsp(oil('north'), 3), g('Red chilli powder', 2), g('Salt', 2), g('Water', 30)], ['fry', 'roast']],
  ['{V} Bhaji', 'maharashtra', 'Maharashtrian', ['root', 'flower', 'leaf', 'bean', 'fruit', 'gourd'], (v, q) => [g(v, q), g('Onion', 40), tsp(oil('maharashtra'), 2), g('Peanuts, raw', 5), g('Coconut, fresh', 10), g('Red chilli powder', 2), g('Salt', 2), g('Water', 40)], ['bhaji', 'bhaaji']],
  ['{V} Vepudu', 'andhra', 'Andhra', ['root', 'flower', 'bean', 'fruit', 'gourd', 'protein'], (v, q) => [g(v, q), g('Onion', 30), tsp(oil('andhra'), 3), g('Red chilli powder', 3), g('Curry leaves', 1), g('Salt', 2), g('Water', 30)], ['vepudu', 'fry', 'vepudu']],
  ['{V} Kura', 'andhra', 'Andhra', null, (v, q) => [g(v, q), g('Onion', 40), g('Tomato', 40), tsp(oil('andhra'), 2), g('Red chilli powder', 2), g('Turmeric powder', 1), g('Curry leaves', 1), g('Salt', 2), g('Water', 70)], ['kura', 'curry']],
  ['{V} Pulusu', 'andhra', 'Andhra', ['root', 'fruit', 'gourd', 'bean'], (v, q) => [g(v, q), g('Onion', 40), g('Tamarind', 8), g('Jaggery', 4), tsp(oil('andhra'), 2), g('Red chilli powder', 3), g('Curry leaves', 1), g('Salt', 2), g('Water', 110)], ['pulusu']],
  ['{V} Pappu', 'andhra', 'Andhra', ['leaf', 'gourd', 'fruit', 'bean'], (v, q) => [g(v, Math.round(q * 0.7)), g('Toor dal, cooked', 80), g('Onion', 20), g('Tomato', 30), tsp(oil('andhra'), 2), g('Curry leaves', 1), g('Salt', 2), g('Water', 60)], ['pappu', 'dal']],
  ['{V} Poriyal', 'tamil', 'Tamil', ['root', 'flower', 'bean', 'fruit', 'gourd', 'leaf'], (v, q) => [g(v, q), g('Coconut, fresh', 15), g('Onion', 20), tsp(oil('tamil'), 2), g('Mustard seeds', 1), g('Curry leaves', 1), g('Salt', 2), g('Water', 20)], ['poriyal', 'palya']],
  ['{V} Kootu', 'tamil', 'Tamil', ['leaf', 'gourd', 'flower', 'bean'], (v, q) => [g(v, Math.round(q * 0.7)), g('Moong dal, cooked', 70), g('Coconut, fresh', 15), tsp(oil('tamil'), 1), g('Mustard seeds', 1), g('Curry leaves', 1), g('Salt', 2), g('Water', 60)], ['kootu']],
  ['{V} Kuzhambu', 'tamil', 'Tamil', ['root', 'fruit', 'gourd', 'bean'], (v, q) => [g(v, q), g('Onion', 40), g('Tomato', 40), g('Tamarind', 10), tsp(oil('tamil'), 2), g('Red chilli powder', 3), g('Curry leaves', 1), g('Salt', 2), g('Water', 120)], ['kuzhambu', 'kulambu']],
  ['{V} Thoran', 'kerala', 'Kerala', ['root', 'flower', 'bean', 'leaf', 'gourd'], (v, q) => [g(v, q), g('Coconut, fresh', 25), tsp(oil('kerala'), 2), g('Mustard seeds', 1), g('Curry leaves', 1), g('Turmeric powder', 1), g('Salt', 2), g('Water', 20)], ['thoran']],
  ['{V} Mezhukkupuratti', 'kerala', 'Kerala', ['root', 'bean', 'fruit', 'gourd'], (v, q) => [g(v, q), g('Onion', 30), tsp(oil('kerala'), 3), g('Red chilli powder', 2), g('Curry leaves', 1), g('Salt', 2), g('Water', 20)], ['mezhukkupuratti', 'ularthiyathu']],
  ['{V} Theeyal', 'kerala', 'Kerala', ['root', 'fruit', 'bean'], (v, q) => [g(v, q), g('Coconut, fresh', 30), g('Tamarind', 8), g('Onion', 30), tsp(oil('kerala'), 2), g('Red chilli powder', 3), g('Curry leaves', 1), g('Salt', 2), g('Water', 100)], ['theeyal']],
  ['{V} Palya', 'karnataka', 'Karnataka', ['root', 'flower', 'bean', 'leaf', 'gourd'], (v, q) => [g(v, q), g('Coconut, fresh', 15), tsp(oil('karnataka'), 2), g('Mustard seeds', 1), g('Curry leaves', 1), g('Salt', 2), g('Water', 20)], ['palya']],
  ['{V} Gojju', 'karnataka', 'Karnataka', ['fruit', 'gourd', 'root'], (v, q) => [g(v, q), g('Tamarind', 8), g('Jaggery', 5), tsp(oil('karnataka'), 2), g('Curry leaves', 1), g('Red chilli powder', 3), g('Salt', 2), g('Water', 80)], ['gojju']],
  ['{V} Bhaja', 'bengal', 'Bengali', ['root', 'flower', 'fruit', 'gourd', 'bean'], (v, q) => [g(v, q), g('Besan, gram flour', 10), tsp(oil('bengal'), 3), g('Turmeric powder', 1), g('Salt', 2), g('Water', 10)], ['bhaja', 'bhaji']],
  ['{V} Torkari', 'bengal', 'Bengali', ['root', 'flower', 'gourd', 'leaf', 'fruit'], (v, q) => [g(v, q), g('Potato', 40), g('Tomato', 30), tsp(oil('bengal'), 2), g('Cumin seeds', 1), g('Turmeric powder', 1), g('Salt', 2), g('Water', 100)], ['torkari', 'dalna']],
  ['{V} Shaak', 'gujarat', 'Gujarati', ['root', 'flower', 'bean', 'leaf', 'fruit', 'gourd'], (v, q) => [g(v, q), g('Onion', 20), tsp(oil('gujarat'), 2), g('Sugar', 3), g('Peanuts, raw', 5), g('Cumin seeds', 1), g('Salt', 2), g('Water', 50)], ['shaak', 'saak']],
  ['{V} Kadhi Style', 'rajasthan', 'Rajasthani', ['root', 'gourd', 'fruit'], (v, q) => [g(v, Math.round(q * 0.7)), g('Curd, plain', 80), g('Besan, gram flour', 10), tsp(oil('rajasthan'), 2), g('Cumin seeds', 1), g('Salt', 2), g('Water', 80)], ['ki sabzi', 'curd']],
  ['{V} Stir Fry', 'global', 'Continental', ['flower', 'bean', 'fruit', 'leaf', 'root', 'protein'], (v, q) => [g(v, q), g('Garlic', 3), g('Soy sauce', 5), tsp('Olive oil', 2), g('Black pepper', 1), g('Salt', 1), g('Water', 20)], ['stir fry', 'saute']],
];

const KIND_SKIP = { protein: ['Bhaji', 'Shaak', 'Torkari'] };

for (const [title, ing, qty, kind, loc] of VEG) {
  for (const [pattern, region, cuisine, kinds, build, words] of STYLES) {
    if (kinds && !kinds.includes(kind)) continue;
    const name = pattern.replace('{V}', title);
    if ((KIND_SKIP[kind] ?? []).some((s) => pattern.includes(s))) continue;
    const word = words[0];
    const al = [];
    // a local name is only an alias for a style of its own region (no Telugu word on a North Indian dish)
    for (const l of loc) if (localOk(l, region)) for (const w of words.slice(0, 2)) al.push(`${l} ${w}`);
    const grams = 0;
    add(name, { c: isGourd(kind) || kind === 'leaf' || ['Sabzi', 'Masala', 'Kura', 'Pulusu', 'Kuzhambu', 'Theeyal', 'Torkari', 'Gojju', 'Kadhi Style', 'Pappu', 'Kootu'].some((s) => pattern.includes(s)) ? 'curry' : 'dry_veg', r: region, cuisine, u: ['katori', 150], items: build(ing, qty, kind), al, grams });
  }
}

// Potato with another vegetable: the Indian pairs people order by name.
const PAIRS = [['Gobi', 'Cauliflower', 110], ['Matar', 'Green peas, raw', 70], ['Baingan', 'Brinjal, eggplant', 100], ['Bhindi', 'Okra, bhindi', 100], ['Palak', 'Spinach', 150], ['Methi', 'Fenugreek leaves', 100],
  ['Capsicum', 'Capsicum, green', 90], ['Beans', 'Green beans', 90], ['Mushroom', 'Mushroom', 100], ['Carrot', 'Carrot', 80], ['Cabbage', 'Cabbage', 100], ['Tomato', 'Tomato', 100], ['Onion', 'Onion', 80], ['Pumpkin', 'Pumpkin', 100],
  ['Paneer', 'Paneer', 60], ['Soya', 'Soya chunks, dry', 25], ['Corn', 'Sweet corn', 60], ['Broccoli', 'Broccoli', 90], ['Drumstick Leaves', 'Drumstick leaves', 70], ['Raw Banana', 'Raw banana', 100]];
for (const [t, ing, q] of PAIRS) {
  add(`Aloo ${t}`, { c: 'dry_veg', r: 'north', cuisine: 'North Indian', u: ['katori', 150], al: [`alu ${t.toLowerCase()}`, `${t.toLowerCase()} aloo`], items: [g('Potato', 80), g(ing, q), g('Onion', 30), g('Tomato', 30), tsp(oil('north'), 2), g('Turmeric powder', 1), g('Red chilli powder', 2), g('Salt', 2), g('Water', 40)] });
  add(`Aloo ${t} Dry`, { c: 'dry_veg', r: 'north', cuisine: 'North Indian', u: ['katori', 150], items: [g('Potato', 80), g(ing, q), g('Onion', 20), tsp(oil('north'), 3), g('Cumin seeds', 1), g('Turmeric powder', 1), g('Salt', 2), g('Water', 20)] });
}
