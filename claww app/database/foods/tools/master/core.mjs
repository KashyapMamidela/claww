// Plan 5, task 5a: shared helpers for the master-list generator. The generator files in this folder are the authoring
// source for master_list.csv and breakdowns.csv (run tools/gen_master.mjs); do not hand-edit those two CSVs.
import { readFileSync } from 'node:fs';
import { parseCsv } from '../../build_foods.mjs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const FOODS = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export const OIL = {
  andhra: 'Oil, groundnut', telangana: 'Oil, groundnut', tamil: 'Oil, sesame', kerala: 'Oil, coconut', karnataka: 'Oil, groundnut',
  maharashtra: 'Oil, groundnut', gujarat: 'Oil, groundnut', bengal: 'Oil, mustard', odisha: 'Oil, mustard', bihar: 'Oil, mustard',
  punjab: 'Oil, sunflower', north: 'Oil, sunflower', rajasthan: 'Oil, groundnut', ne: 'Oil, mustard', kashmir: 'Oil, mustard',
  goa: 'Oil, coconut', global: 'Oil, sunflower', mess: 'Oil, sunflower', street: 'Oil, sunflower', chinese: 'Oil, sunflower',
};
export const oil = (region) => OIL[region] ?? 'Oil, sunflower';

/** [ingredient, qty, unit]: unit 'g' means grams. */
export const g = (name, qty) => [name, qty, 'g'];
export const tsp = (name, qty) => [name, qty, 'tsp'];
export const pc = (name, qty, unit) => [name, qty, unit];

const spellings = [
  [/chicken/g, 'chiken|chikken'], [/paneer/g, 'panir|paner'], [/aloo/g, 'alu|aaloo'], [/gobi/g, 'gobhi|gobhi'], [/dal\b/g, 'daal|dhal'],
  [/roti/g, 'chapati|chapathi'], [/biryani/g, 'biriyani|briyani'], [/masala/g, 'masaala'], [/mutton/g, 'goat meat|mutton'],
  [/bhindi/g, 'okra|bendakaya|vendakkai'], [/baingan/g, 'brinjal|eggplant|vankaya'], [/palak/g, 'spinach|keerai'], [/kheer/g, 'payasam|payasa'],
  [/dosa/g, 'dosai|dose'], [/idli/g, 'idly'], [/sabzi/g, 'sabji|subzi'], [/chole/g, 'chana masala|chhole'], [/paratha/g, 'parantha|parota'],
  [/lassi/g, 'lassi|lacchi'], [/halwa/g, 'halva'], [/laddu/g, 'ladoo|laddoo'], [/\bfried rice\b/g, 'fry rice'], [/noodles/g, 'noodle|nuudles'],
];
export function autoAliases(name) {
  const lower = name.toLowerCase();
  const out = new Set();
  for (const [re, alt] of spellings) {
    if (re.test(lower)) for (const a of alt.split('|')) out.add(lower.replace(re, a));
    re.lastIndex = 0;
  }
  out.delete(lower);
  return [...out];
}

// ── draft translations, word by word (name_review stays 'draft'; a name with any unknown word gets none) ─────────────
export const TR = {};
const T = (en, hi, te) => { TR[en.toLowerCase()] = [hi, te]; };
for (const [en, hi, te] of [
  ['aloo', 'आलू', 'బంగాళాదుంప'], ['potato', 'आलू', 'బంగాళాదుంప'], ['gobi', 'गोभी', 'కాలీఫ్లవర్'], ['cauliflower', 'फूलगोभी', 'కాలీఫ్లవర్'],
  ['cabbage', 'पत्तागोभी', 'క్యాబేజీ'], ['carrot', 'गाजर', 'క్యారెట్'], ['beans', 'बीन्स', 'బీన్స్'], ['peas', 'मटर', 'బఠానీ'], ['matar', 'मटर', 'బఠానీ'],
  ['palak', 'पालक', 'పాలకూర'], ['spinach', 'पालक', 'పాలకూర'], ['methi', 'मेथी', 'మెంతికూర'], ['bhindi', 'भिंडी', 'బెండకాయ'], ['okra', 'भिंडी', 'బెండకాయ'],
  ['baingan', 'बैंगन', 'వంకాయ'], ['brinjal', 'बैंगन', 'వంకాయ'], ['capsicum', 'शिमला मिर्च', 'క్యాప్సికమ్'], ['beetroot', 'चुकंदर', 'బీట్‌రూట్'],
  ['mushroom', 'मशरूम', 'పుట్టగొడుగులు'], ['pumpkin', 'कद्दू', 'గుమ్మడికాయ'], ['corn', 'भुट्टा', 'మొక్కజొన్న'], ['paneer', 'पनीर', 'పనీర్'],
  ['dal', 'दाल', 'పప్పు'], ['curry', 'करी', 'కూర'], ['fry', 'फ्राई', 'వేపుడు'], ['masala', 'मसाला', 'మసాలా'], ['rice', 'चावल', 'అన్నం'],
  ['roti', 'रोटी', 'రొట్టె'], ['paratha', 'पराठा', 'పరోటా'], ['chicken', 'चिकन', 'చికెన్'], ['mutton', 'मटन', 'మటన్'], ['fish', 'मछली', 'చేప'],
  ['egg', 'अंडा', 'గుడ్డు'], ['prawn', 'झींगा', 'రొయ్యలు'], ['prawns', 'झींगा', 'రొయ్యలు'], ['biryani', 'बिरयानी', 'బిర్యానీ'], ['pulao', 'पुलाव', 'పులావ్'],
  ['dosa', 'डोसा', 'దోశ'], ['idli', 'इडली', 'ఇడ్లీ'], ['uttapam', 'उत्तपम', 'ఉతప్పం'], ['sambar', 'सांभर', 'సాంబార్'], ['rasam', 'रसम', 'చారు'],
  ['curd', 'दही', 'పెరుగు'], ['lassi', 'लस्सी', 'లస్సీ'], ['chai', 'चाय', 'టీ'], ['tea', 'चाय', 'టీ'], ['coffee', 'कॉफी', 'కాఫీ'], ['milk', 'दूध', 'పాలు'],
  ['sweet', 'मीठा', 'తీపి'], ['halwa', 'हलवा', 'హల్వా'], ['kheer', 'खीर', 'పాయసం'], ['laddu', 'लड्डू', 'లడ్డు'], ['soup', 'सूप', 'సూప్'],
  ['salad', 'सलाद', 'సలాడ్'], ['chutney', 'चटनी', 'చట్నీ'], ['pickle', 'अचार', 'పచ్చడి'], ['raita', 'रायता', 'రైతా'], ['sandwich', 'सैंडविच', 'శాండ్‌విచ్'],
  ['noodles', 'नूडल्स', 'నూడుల్స్'], ['fried', 'फ्राइड', 'ఫ్రైడ్'], ['juice', 'जूस', 'జ్యూస్'], ['shake', 'शेक', 'షేక్'], ['tomato', 'टमाटर', 'టమాటా'],
  ['onion', 'प्याज़', 'ఉల్లిపాయ'], ['garlic', 'लहसुन', 'వెల్లుల్లి'], ['ginger', 'अदरक', 'అల్లం'], ['lemon', 'नींबू', 'నిమ్మకాయ'], ['coconut', 'नारियल', 'కొబ్బరి'],
  ['peanut', 'मूंगफली', 'వేరుశెనగ'], ['mango', 'आम', 'మామిడి'], ['banana', 'केला', 'అరటి'], ['apple', 'सेब', 'ఆపిల్'], ['orange', 'संतरा', 'నారింజ'],
  ['papaya', 'पपीता', 'బొప్పాయి'], ['grapes', 'अंगूर', 'ద్రాక్ష'], ['pomegranate', 'अनार', 'దానిమ్మ'], ['guava', 'अमरूद', 'జామ'], ['watermelon', 'तरबूज', 'పుచ్చకాయ'],
  ['pineapple', 'अनानास', 'పైనాపిల్'], ['dates', 'खजूर', 'ఖర్జూరం'], ['almonds', 'बादाम', 'బాదం'], ['cashew', 'काजू', 'జీడిపప్పు'], ['oats', 'ओट्स', 'ఓట్స్'],
  ['poha', 'पोहा', 'అటుకులు'], ['upma', 'उपमा', 'ఉప్మా'], ['khichdi', 'खिचड़ी', 'కిచిడీ'], ['bread', 'ब्रेड', 'బ్రెడ్'], ['toast', 'टोस्ट', 'టోస్ట్'],
  ['pizza', 'पिज़्ज़ा', 'పిజ్జా'], ['burger', 'बर्गर', 'బర్గర్'], ['pasta', 'पास्ता', 'పాస్తా'], ['momos', 'मोमोज़', 'మోమోస్'], ['roll', 'रोल', 'రోల్'],
  ['wrap', 'रैप', 'ర్యాప్'], ['samosa', 'समोसा', 'సమోసా'], ['pakora', 'पकोड़ा', 'పకోడీ'], ['bhaji', 'भाजी', 'భాజీ'], ['sabzi', 'सब्ज़ी', 'కూర'],
  ['kurma', 'कुर्मा', 'కుర్మా'], ['korma', 'कोरमा', 'కుర్మా'], ['tikka', 'टिक्का', 'టిక్కా'], ['kebab', 'कबाब', 'కబాబ్'], ['butter', 'बटर', 'బటర్'],
  ['hot', 'गरम', 'వేడి'], ['cold', 'ठंडा', 'చల్లని'], ['green', 'हरा', 'పచ్చి'], ['black', 'काला', 'నల్ల'], ['white', 'सफ़ेद', 'తెల్ల'], ['red', 'लाल', 'ఎరుపు'],
  ['boiled', 'उबला', 'ఉడికించిన'], ['roasted', 'भुना', 'వేయించిన'], ['sprouts', 'अंकुरित', 'మొలకలు'], ['moong', 'मूंग', 'పెసర'], ['chana', 'चना', 'శనగ'],
  ['rajma', 'राजमा', 'రాజ్మా'], ['toor', 'तुअर', 'కంది'], ['masoor', 'मसूर', 'మసూర్'], ['urad', 'उड़द', 'మినప'], ['tofu', 'टोफू', 'టోఫు'], ['soya', 'सोया', 'సోయా'],
  ['ghee', 'घी', 'నెయ్యి'], ['jeera', 'जीरा', 'జీలకర్ర'], ['plain', 'सादा', 'సాదా'], ['special', 'स्पेशल', 'స్పెషల్'], ['mixed', 'मिक्स', 'మిక్స్'], ['veg', 'सब्ज़ी', 'వెజ్'],
  ['vegetable', 'सब्ज़ी', 'కూరగాయల'], ['stuffed', 'भरवां', 'స్టఫ్డ్'], ['sweet corn', 'स्वीट कॉर्न', 'స్వీట్ కార్న్'], ['tandoori', 'तंदूरी', 'తందూరి'], ['chilli', 'चिली', 'చిల్లీ'],
  ['manchurian', 'मंचूरियन', 'మంచూరియన్'], ['fried rice', 'फ्राइड राइस', 'ఫ్రైడ్ రైస్'], ['whey', 'व्हे', 'వే'], ['protein', 'प्रोटीन', 'ప్రోటీన్'], ['peanut butter', 'पीनट बटर', 'పీనట్ బటర్'],
  ['water', 'पानी', 'నీళ్లు'], ['buttermilk', 'छाछ', 'మజ్జిగ'], ['jaggery', 'गुड़', 'బెల్లం'], ['sugar', 'चीनी', 'చక్కెర'], ['honey', 'शहद', 'తేనె'], ['cheese', 'चीज़', 'చీజ్'],
]) T(en, hi, te);

/** Word-by-word draft; null when any word is unknown (so nothing is guessed). */
export function draftName(name, lang) {
  const words = name.toLowerCase().replace(/[(),]/g, ' ').split(/\s+/).filter(Boolean);
  const parts = [];
  for (const w of words) {
    const t = TR[w];
    if (!t) return '';
    parts.push(t[lang === 'hi' ? 0 : 1]);
  }
  return parts.join(' ');
}

const csvCell = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const csvRow = (cells) => cells.map(csvCell).join(',');

export function loadIngredients() {
  const rd = (f) => parseCsv(readFileSync(join(FOODS, f), 'utf8'));
  const names = new Set();
  const info = new Map();
  const grams = new Map();
  for (const f of ['ingredients.csv', 'ingredients_usda.csv']) {
    for (const r of rd(f)) { names.add(r.name); info.set(r.name, { diet: r.diet, jain: String(r.jain_ok).toLowerCase() === 'true' }); }
  }
  for (const f of ['units.csv', 'units_usda.csv']) for (const r of rd(f)) grams.set(`${r.food}|${r.unit}`, Number(r.grams));
  // names already taken (ingredients and the hand-made dishes): the master list must not duplicate them
  // 'Chicken biryani' is split into (home) and (restaurant) in dishes.csv; the bare name stays free for the alias
  const taken = new Set([...names, 'Chicken biryani', ...rd('dishes.csv').map((r) => r.name)].map((n) => n.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()));
  return { names, grams, info, taken };
}

export const dishes = [];
const seen = new Set();
export const stats = { duplicates: 0, unknownIngredients: new Set() };
let ING = null;

/** One master-list row with its breakdown. o: { c category, r region, u [unit, grams?], items, al aliases, hi, te, diet? } */
export function add(name, o) {
  ING ??= loadIngredients();
  const key = norm(name);
  if (existingDish(name)) { stats.duplicates++; return; }
  if (seen.has(key)) { stats.duplicates++; return; }
  seen.add(key);
  for (const [ing, , unit] of o.items) {
    if (!ING.names.has(ing)) stats.unknownIngredients.add(ing);
    else if (unit !== 'g' && !ING.grams.has(`${ing}|${unit}`)) stats.unknownIngredients.add(`${ing} (unit ${unit})`);
  }
  // an ingredient listed twice in one breakdown becomes one line
  const merged = new Map();
  for (const [ing, qty, unit] of o.items) { const k = `${ing}|${unit}`; merged.set(k, [ing, (merged.get(k)?.[1] ?? 0) + qty, unit]); }
  dishes.push({ name, ...o, items: [...merged.values()] });
}
export const ingredientGrams = () => (ING ??= loadIngredients()).grams;
export const ingredientInfo = () => (ING ??= loadIngredients()).info;
export const existingDish = (name) => { ING ??= loadIngredients(); const k = norm(name); return ING.taken.has(k); };
export const normName = norm;
