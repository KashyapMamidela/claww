// Non-veg, egg, paneer and dal dishes: each protein in the styles of the regions that cook it that way.
import { add, g, tsp, oil } from './core.mjs';

const PROT = [
  ['Chicken', 'Chicken breast, cooked', 150, 'meat', ['chiken', 'kodi', 'kozhi', 'murgh', 'kori']], ['Chicken Thigh', 'Chicken thigh, cooked', 150, 'meat', ['leg piece']],
  ['Mutton', 'Mutton, cooked', 150, 'meat', ['goat', 'gosht', 'mamsam', 'aattu kari']], ['Fish', 'Rohu, cooked', 150, 'fish', ['chepa', 'meen', 'machhi', 'maach', 'rohu']],
  ['Pomfret', 'Pomfret, cooked', 150, 'fish', ['paplet', 'vavval']], ['Prawn', 'Shrimp, cooked', 120, 'fish', ['royyalu', 'chemmeen', 'jhinga', 'eral', 'shrimp']],
  ['Crab', 'Crab, cooked', 120, 'fish', ['nandu', 'kekda']], ['Egg', 'Egg, boiled', 100, 'egg', ['guddu', 'muttai', 'anda', 'mutta']],
  ['Paneer', 'Paneer', 100, 'veg', ['panir', 'cottage cheese']], ['Soya', 'Soya chunks, dry', 40, 'veg', ['meal maker', 'nutrela']], ['Tofu', 'Tofu, firm', 120, 'veg', ['bean curd']],
  ['Mushroom', 'Mushroom, cooked', 150, 'veg', ['kumbh']], ['Beef', 'Beef, cooked', 150, 'meat', ['bhuna beef', 'maadu']], ['Pork', 'Pork, cooked', 150, 'meat', ['pandi', 'pork']],
  ['Mackerel', 'Mackerel, cooked', 130, 'fish', ['bangda', 'ayala', 'kanangeluthi']], ['Squid', 'Squid, cooked', 120, 'fish', ['calamari', 'koonthal']],
];
const base = (r, extra = []) => (p, q) => [g(p, q), g('Onion', 70), g('Tomato', 60), g('Garlic', 4), g('Ginger', 4), tsp(oil(r), 3), g('Red chilli powder', 3), g('Turmeric powder', 1), g('Salt', 3), g('Water', 80), ...extra];
const STY = [
  ['{P} Curry', 'north', 'North Indian', null, base('north', [g('Curd, plain', 20)])], ['{P} Masala', 'north', 'North Indian', null, base('north', [g('Curry powder', 3)])],
  ['{P} Fry', 'andhra', 'Andhra', null, (p, q) => [g(p, q), g('Onion', 30), tsp(oil('andhra'), 4), g('Red chilli powder', 4), g('Curry leaves', 1), g('Garlic', 4), g('Salt', 3)]],
  ['{P} Pulusu', 'andhra', 'Andhra', ['fish', 'meat', 'egg'], (p, q) => [g(p, q), g('Onion', 50), g('Tamarind', 10), tsp(oil('andhra'), 3), g('Red chilli powder', 4), g('Curry leaves', 1), g('Salt', 3), g('Water', 130)]],
  ['{P} Kura', 'andhra', 'Andhra', null, base('andhra', [g('Coconut, fresh', 10), g('Curry leaves', 1)])],
  ['{P} Chettinad', 'tamil', 'Tamil', null, base('tamil', [g('Coconut, fresh', 20), g('Black pepper', 2), g('Curry leaves', 1)])],
  ['{P} Kuzhambu', 'tamil', 'Tamil', ['fish', 'meat', 'egg'], (p, q) => [g(p, q), g('Onion', 50), g('Tomato', 40), g('Tamarind', 10), tsp(oil('tamil'), 3), g('Red chilli powder', 3), g('Curry leaves', 1), g('Salt', 3), g('Water', 130)]],
  ['{P} Roast', 'kerala', 'Kerala', null, base('kerala', [g('Coconut, fresh', 20), g('Black pepper', 2), g('Curry leaves', 1)])],
  ['{P} Moilee', 'kerala', 'Kerala', ['fish', 'egg'], (p, q) => [g(p, q), g('Coconut milk', 100), g('Onion', 40), g('Green chilli', 5), g('Ginger', 4), tsp(oil('kerala'), 2), g('Curry leaves', 1), g('Salt', 3)]],
  ['{P} Sukka', 'karnataka', 'Karnataka', null, (p, q) => [g(p, q), g('Coconut, fresh', 30), g('Onion', 40), tsp(oil('karnataka'), 3), g('Red chilli powder', 4), g('Coriander seeds', 2), g('Salt', 3)]],
  ['{P} Kolhapuri', 'maharashtra', 'Maharashtrian', null, base('maharashtra', [g('Coconut, dried', 10), g('Red chilli powder', 3)])],
  ['{P} Jhol', 'bengal', 'Bengali', null, (p, q) => [g(p, q), g('Potato', 60), g('Onion', 40), g('Tomato', 30), tsp(oil('bengal'), 3), g('Turmeric powder', 1), g('Cumin seeds', 1), g('Salt', 3), g('Water', 140)]],
  ['{P} Korma', 'north', 'Mughlai', null, base('north', [g('Curd, plain', 40), g('Cashew nuts, raw', 10), g('Cream, heavy', 10)])],
  ['{P} Tikka', 'punjab', 'Punjabi', null, (p, q) => [g(p, q), g('Curd, plain', 40), tsp(oil('punjab'), 2), g('Red chilli powder', 3), g('Ginger', 4), g('Garlic', 4), g('Salt', 2)]],
  ['Tandoori {P}', 'punjab', 'Punjabi', null, (p, q) => [g(p, q), g('Curd, plain', 40), tsp(oil('punjab'), 2), g('Red chilli powder', 3), g('Lemon juice', 5), g('Salt', 2)]],
  ['Butter {P}', 'punjab', 'Punjabi', null, (p, q) => [g(p, q), g('Tomato puree', 100), g('Butter', 12), g('Cream, heavy', 20), g('Onion', 30), g('Garlic', 3), g('Red chilli powder', 2), g('Salt', 2)]],
  ['{P} Biryani', 'andhra', 'Hyderabadi', null, (p, q) => [g(p, q), g('Rice, white, cooked', 200), g('Onion', 60), g('Curd, plain', 30), tsp('Ghee', 2), tsp(oil('andhra'), 2), g('Red chilli powder', 3), g('Mint leaves', 3), g('Salt', 3)]],
  ['{P} Pulao', 'north', 'North Indian', null, (p, q) => [g(p, Math.round(q * 0.7)), g('Rice, white, cooked', 180), g('Onion', 40), tsp('Ghee', 2), g('Cumin seeds', 1), g('Salt', 2)]],
  ['{P} Fried Rice', 'chinese', 'Indo-Chinese', null, (p, q) => [g(p, Math.round(q * 0.6)), g('Rice, white, cooked', 200), g('Carrot', 20), g('Cabbage', 20), g('Spring onion', 10), g('Soy sauce', 6), tsp(oil('chinese'), 2), g('Salt', 1)]],
  ['{P} Noodles', 'chinese', 'Indo-Chinese', null, (p, q) => [g(p, Math.round(q * 0.6)), g('Noodles, egg, cooked', 200), g('Carrot', 20), g('Cabbage', 20), g('Soy sauce', 6), tsp(oil('chinese'), 2), g('Salt', 1)]],
  ['{P} Manchurian', 'chinese', 'Indo-Chinese', null, (p, q) => [g(p, q), g('Corn flour, starch', 15), g('Onion', 30), g('Capsicum, green', 20), g('Soy sauce', 8), g('Tomato ketchup', 10), tsp(oil('chinese'), 4), g('Garlic', 4)]],
  ['{P} 65', 'tamil', 'Tamil', ['meat', 'fish', 'veg'], (p, q) => [g(p, q), g('Corn flour, starch', 15), g('Curd, plain', 15), g('Red chilli powder', 3), g('Curry leaves', 1), tsp(oil('tamil'), 4), g('Salt', 2)]],
  ['{P} Sandwich', 'global', 'Continental', ['meat', 'egg', 'veg'], (p, q) => [g(p, Math.round(q * 0.6)), g('Bread, whole wheat', 56), g('Cheese slice', 20), g('Mayonnaise', 14), g('Lettuce and salad greens', 15), g('Tomato', 20)]],
  ['{P} Roll', 'street', 'Street Food', null, (p, q) => [g(p, Math.round(q * 0.6)), g('Wheat flour, maida' in {} ? 'Maida' : 'Maida', 60), g('Onion', 25), g('Green chilli', 3), tsp(oil('street'), 2), g('Salt', 1)]],
  ['{P} Salad', 'global', 'Continental', null, (p, q) => [g(p, q), g('Lettuce and salad greens', 50), g('Cucumber', 40), g('Tomato', 40), tsp('Olive oil', 1), g('Lemon juice', 5), g('Salt', 1)]],
  ['{P} Stir Fry', 'chinese', 'Indo-Chinese', null, (p, q) => [g(p, q), g('Capsicum, green', 30), g('Onion', 30), g('Soy sauce', 8), tsp(oil('chinese'), 2), g('Garlic', 4), g('Black pepper', 1)]],
  ['{P} Soup', 'global', 'Continental', ['meat', 'fish', 'egg', 'veg'], (p, q) => [g(p, Math.round(q * 0.5)), g('Carrot', 30), g('Onion', 20), g('Black pepper', 1), g('Salt', 2), g('Water', 250)]],
  ['Grilled {P}', 'global', 'Continental', ['meat', 'fish', 'veg'], (p, q) => [g(p, q), tsp('Olive oil', 1), g('Lemon juice', 5), g('Black pepper', 1), g('Salt', 2)]],
  ['{P} Bhurji', 'north', 'North Indian', ['egg', 'veg'], (p, q) => [g(p, q), g('Onion', 40), g('Tomato', 40), g('Green chilli', 3), tsp(oil('north'), 2), g('Turmeric powder', 1), g('Salt', 2)]],
];
for (const [title, ing, qty, kind, loc] of PROT) {
  for (const [pat, region, cuisine, kinds, build] of STY) {
    if (kinds && !kinds.includes(kind)) continue;
    if (kind === 'egg' && /Biryani|Pulao|Fried Rice|Noodles/.test(pat) === false && /Tikka|Korma|Roast|Sukka|Kolhapuri|Butter|Tandoori|Manchurian|Stir Fry|Grilled/.test(pat)) continue;
    const name = pat.replace('{P}', title);
    const al = loc.map((l) => pat.replace('{P}', l).toLowerCase());
    const c = /Biryani|Pulao|Fried Rice|Noodles/.test(pat) ? 'rice_dish' : /Sandwich|Roll/.test(pat) ? 'snack' : /Soup/.test(pat) ? 'soup' : /Salad/.test(pat) ? 'salad' : /Fry|65|Manchurian|Tikka|Tandoori|Sukka|Roast|Grilled|Stir/.test(pat) ? 'dry_nonveg' : 'curry';
    add(name, { c, r: region, cuisine, u: ['katori', 150], items: build(ing, qty), al, diet: kind });
  }
}

// Dals, sambar-style and rasam-style liquids.
const DAL = [['Toor Dal', 'Toor dal, cooked', 'dal'], ['Moong Dal', 'Moong dal, cooked', 'dal'], ['Masoor Dal', 'Masoor dal, cooked', 'dal'], ['Chana Dal', 'Chana, cooked', 'dal'], ['Mixed Dal', 'Toor dal, cooked', 'dal'], ['Rajma', 'Rajma, cooked', 'rajma'], ['Chole', 'Chana, cooked', 'rajma'], ['Black Bean', 'Black beans, cooked', 'rajma']];
const DSTY = [
  ['{D} Tadka', 'north', 'North Indian', (d) => [g(d, 180), g('Onion', 20), g('Tomato', 30), tsp('Ghee', 1), g('Cumin seeds', 1), g('Garlic', 3), g('Turmeric powder', 1), g('Salt', 2)]],
  ['{D} Fry', 'north', 'North Indian', (d) => [g(d, 180), g('Onion', 40), g('Tomato', 40), tsp(oil('north'), 2), g('Garlic', 4), g('Red chilli powder', 2), g('Salt', 2)]],
  ['{D} Palak', 'north', 'North Indian', (d) => [g(d, 150), g('Spinach', 100), g('Onion', 20), tsp('Ghee', 1), g('Garlic', 3), g('Salt', 2)]],
  ['{D} Pappu', 'andhra', 'Andhra', (d) => [g(d, 180), g('Tomato', 40), g('Onion', 20), tsp(oil('andhra'), 1), g('Curry leaves', 1), g('Turmeric powder', 1), g('Salt', 2)]],
  ['{D} Sambar', 'tamil', 'Tamil', (d) => [g(d, 100), g('Onion', 30), g('Tomato', 30), g('Drumstick leaves', 10), g('Tamarind', 6), tsp(oil('tamil'), 1), g('Mustard seeds', 1), g('Curry leaves', 1), g('Salt', 2), g('Water', 150)]],
  ['{D} Kootu', 'tamil', 'Tamil', (d) => [g(d, 120), g('Coconut, fresh', 15), g('Cabbage', 50), tsp(oil('tamil'), 1), g('Mustard seeds', 1), g('Salt', 2)]],
  ['{D} Amti', 'maharashtra', 'Maharashtrian', (d) => [g(d, 150), g('Jaggery', 4), g('Tamarind', 5), g('Coconut, dried', 5), tsp('Ghee', 1), g('Mustard seeds', 1), g('Salt', 2)]],
  ['{D} Dalma', 'odisha', 'Odia', (d) => [g(d, 150), g('Potato', 40), g('Pumpkin', 40), g('Coconut, fresh', 10), tsp(oil('odisha'), 1), g('Cumin seeds', 1), g('Salt', 2)]],
  ['{D} Soup', 'global', 'Continental', (d) => [g(d, 120), g('Carrot', 30), g('Onion', 20), g('Garlic', 3), g('Black pepper', 1), g('Salt', 2), g('Water', 200)]],
];
for (const [t, ing, k] of DAL) for (const [pat, region, cuisine, build] of DSTY) {
  if (k === 'rajma' && /Palak|Sambar|Kootu|Amti|Dalma|Pappu/.test(pat)) continue;
  add(pat.replace('{D}', t), { c: 'dal', r: region, cuisine, u: ['katori', 150], items: build(ing), al: [pat.replace('{D}', t).toLowerCase().replace('dal', 'daal')] });
}
for (const [t, ing, q] of [['Paneer', 'Paneer', 90], ['Egg', 'Egg, boiled', 100], ['Soya', 'Soya chunks, dry', 35]]) add(`${t} Wrap`, { c: 'snack', r: 'street', cuisine: 'Street Food', u: ['piece', 200], items: [g(ing, q), g('Maida', 60), g('Onion', 25), g('Capsicum, green', 20), tsp(oil('street'), 2), g('Tomato ketchup', 10), g('Salt', 1)] });
