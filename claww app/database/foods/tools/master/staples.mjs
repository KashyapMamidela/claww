// Breads and rice dishes: families built from a base plus fillings/variants.
import { add, g, tsp, oil } from './core.mjs';

const FILL = [['Aloo', [g('Potato', 70)]], ['Gobi', [g('Cauliflower', 70)]], ['Paneer', [g('Paneer', 50)]], ['Methi', [g('Fenugreek leaves', 40)]], ['Palak', [g('Spinach', 50)]], ['Mooli', [g('Radish', 60)]],
  ['Onion', [g('Onion', 60)]], ['Egg', [g('Egg, scrambled', 60)]], ['Chicken Keema', [g('Chicken breast, cooked', 60)]], ['Mutton Keema', [g('Mutton, cooked', 60)]], ['Soya', [g('Soya chunks, dry', 20)]], ['Mixed Veg', [g('Mixed vegetables, frozen cooked', 70)]],
  ['Cheese', [g('Cheddar cheese', 30)]], ['Paneer Onion', [g('Paneer', 40), g('Onion', 30)]], ['Dal', [g('Moong dal, cooked', 60)]], ['Sattu', [g('Besan, gram flour', 30)]], ['Carrot', [g('Carrot', 60)]], ['Cabbage', [g('Cabbage', 60)]], ['Beetroot', [g('Beetroot', 60)]], ['Pumpkin', [g('Pumpkin', 60)]],
  ['Peas', [g('Green peas, raw', 60)]], ['Mushroom', [g('Mushroom', 60)]], ['Sweet Potato', [g('Sweet potato', 70)]], ['Ragi', [g('Ragi flour', 20)]], ['Coconut', [g('Coconut, fresh', 25), g('Jaggery', 10)]], ['Jaggery', [g('Jaggery', 20)]], ['Ghee', []], ['Butter', [g('Butter', 10)]], ['Plain', []]];
for (const [f, items] of FILL) {
  add(`${f} Paratha`, { c: 'bread', r: 'north', cuisine: 'North Indian', u: ['piece', 90], al: [`${f.toLowerCase()} parantha`, `${f.toLowerCase()} parotta`], items: [g('Wheat flour, atta', 50), ...items, tsp(f === 'Ghee' ? 'Ghee' : oil('north'), 1), g('Salt', 1), g('Water', 25)] });
  add(`${f} Roti Roll`, { c: 'bread', r: 'street', cuisine: 'Street Food', u: ['piece', 150], items: [g('Wheat flour, atta', 50), ...items, g('Onion', 15), tsp(oil('street'), 1), g('Salt', 1)] });
  add(`${f} Kulcha`, { c: 'bread', r: 'punjab', cuisine: 'Punjabi', u: ['piece', 100], items: [g('Maida', 60), ...items, g('Curd, plain', 10), tsp('Butter', 1), g('Salt', 1)] });
  add(`${f} Thepla`, { c: 'bread', r: 'gujarat', cuisine: 'Gujarati', u: ['piece', 50], items: [g('Wheat flour, atta', 30), ...items.slice(0, 1), g('Besan, gram flour', 5), g('Curd, plain', 8), tsp(oil('gujarat'), 1), g('Salt', 1)] });
}
const P = (n, items, r, u = 'piece', ug = 60) => add(n, { c: 'bread', r, cuisine: '', u: [u, ug], items });
P('Roti', [g('Wheat flour, atta', 32), g('Water', 8)], 'north'); P('Phulka', [g('Wheat flour, atta', 28), g('Water', 8)], 'north');
P('Chapati with Oil', [g('Wheat flour, atta', 35), tsp(oil('north'), 1)], 'north'); P('Naan', [g('Maida', 70), g('Curd, plain', 15), tsp('Butter', 1), g('Salt', 1)], 'punjab', 'piece', 90);
P('Butter Naan', [g('Maida', 70), g('Curd, plain', 15), g('Butter', 10), g('Salt', 1)], 'punjab', 'piece', 95); P('Garlic Naan', [g('Maida', 70), g('Garlic', 5), g('Butter', 8), g('Salt', 1)], 'punjab', 'piece', 95);
P('Tandoori Roti', [g('Wheat flour, atta', 45), g('Salt', 1)], 'punjab'); P('Puri', [g('Wheat flour, atta', 30), tsp(oil('north'), 3), g('Salt', 1)], 'north', 'piece', 35);
P('Bhatura', [g('Maida', 70), g('Curd, plain', 15), tsp(oil('north'), 3), g('Salt', 1)], 'punjab', 'piece', 90); P('Jowar Roti', [g('Jowar, sorghum', 45), g('Salt', 1)], 'karnataka');
P('Bajra Roti', [g('Bajra, pearl millet', 45), tsp('Ghee', 1), g('Salt', 1)], 'rajasthan'); P('Ragi Roti', [g('Ragi flour', 45), g('Salt', 1)], 'karnataka');
P('Rice Roti', [g('Rice flour', 45), g('Salt', 1)], 'karnataka'); P('Missi Roti', [g('Wheat flour, atta', 25), g('Besan, gram flour', 20), g('Salt', 1)], 'punjab');
P('Makki Roti', [g('Cornmeal', 50), g('Salt', 1)], 'punjab'); P('Appam', [g('Rice flour', 40), g('Coconut milk', 30), g('Sugar', 3), g('Salt', 1)], 'kerala');
P('Pathiri', [g('Rice flour', 45), g('Coconut, fresh', 10), g('Salt', 1)], 'kerala'); P('Parotta', [g('Maida', 80), tsp(oil('kerala'), 3), g('Salt', 1)], 'kerala', 'piece', 90);
P('Luchi', [g('Maida', 40), tsp(oil('bengal'), 3), g('Salt', 1)], 'bengal', 'piece', 40);
P('Pesarattu', [g('Moong dal, raw', 40), g('Rice flour', 10), g('Green chilli', 3), g('Onion', 15), tsp(oil('andhra'), 2), g('Salt', 1)], 'andhra', 'piece', 100);
P('Bread Toast with Butter', [g('Bread, white', 56), g('Butter', 10)], 'global', 'slice', 30); P('Whole Wheat Toast with Butter', [g('Bread, whole wheat', 56), g('Butter', 10)], 'global', 'slice', 30);
P('Bread Omelette', [g('Bread, white', 56), g('Egg, whole', 100), g('Onion', 15), tsp(oil('street'), 2), g('Salt', 1)], 'street', 'plate', 200);
P('French Toast', [g('Bread, white', 56), g('Egg, whole', 50), g('Milk, whole', 30), g('Sugar', 5), g('Butter', 5)], 'global', 'slice', 60); P('Bread Jam', [g('Bread, white', 56), g('Sugar', 15)], 'global', 'slice', 40);
P('Peanut Butter Toast', [g('Bread, whole wheat', 56), g('Peanut butter', 16)], 'global', 'slice', 40); P('Avocado Toast', [g('Bread, whole wheat', 56), g('Avocado', 70), g('Salt', 1), g('Lemon juice', 3)], 'global', 'slice', 90);
P('Egg Toast', [g('Bread, whole wheat', 56), g('Egg, fried', 46), g('Salt', 1)], 'global', 'slice', 80); P('Cheese Toast', [g('Bread, white', 56), g('Cheddar cheese', 30), g('Butter', 5)], 'global', 'slice', 70);

// Rice dishes: [name, region, extra items]. Rice itself is added below.
const RICE = [['Lemon Rice', 'tamil', [g('Lemon juice', 12), g('Peanuts, raw', 10), g('Curry leaves', 1), g('Mustard seeds', 1), tsp(oil('tamil'), 2), g('Turmeric powder', 1), g('Green chilli', 3)]],
  ['Tamarind Rice', 'tamil', [g('Tamarind', 15), g('Peanuts, raw', 10), g('Curry leaves', 1), g('Mustard seeds', 1), tsp(oil('tamil'), 3), g('Red chilli powder', 2)]],
  ['Curd Rice', 'tamil', [g('Curd, plain', 120), g('Milk, whole', 30), g('Mustard seeds', 1), g('Curry leaves', 1), g('Green chilli', 3), g('Ginger', 2)]],
  ['Tomato Rice', 'andhra', [g('Tomato', 120), g('Onion', 40), tsp(oil('andhra'), 2), g('Red chilli powder', 2), g('Curry leaves', 1)]],
  ['Coconut Rice', 'karnataka', [g('Coconut, fresh', 40), g('Cashew nuts, raw', 8), tsp(oil('karnataka'), 2), g('Mustard seeds', 1), g('Curry leaves', 1)]],
  ['Jeera Rice', 'north', [g('Cumin seeds', 2), tsp('Ghee', 2), g('Salt', 2)]], ['Ghee Rice', 'tamil', [tsp('Ghee', 3), g('Cashew nuts, raw', 8), g('Cardamom', 1), g('Salt', 2)]],
  ['Vegetable Pulao', 'north', [g('Mixed vegetables, frozen cooked', 80), g('Onion', 30), tsp('Ghee', 2), g('Cumin seeds', 1), g('Salt', 2)]], ['Peas Pulao', 'north', [g('Green peas, raw', 70), tsp('Ghee', 2), g('Cumin seeds', 1), g('Salt', 2)]],
  ['Vegetable Biryani', 'andhra', [g('Mixed vegetables, frozen cooked', 100), g('Onion', 50), g('Curd, plain', 30), tsp(oil('andhra'), 2), tsp('Ghee', 2), g('Mint leaves', 3), g('Red chilli powder', 3), g('Salt', 3)]],
  ['Paneer Biryani', 'andhra', [g('Paneer', 70), g('Onion', 50), g('Curd, plain', 30), tsp(oil('andhra'), 2), tsp('Ghee', 2), g('Mint leaves', 3), g('Red chilli powder', 3), g('Salt', 3)]],
  ['Egg Biryani', 'andhra', [g('Egg, boiled', 100), g('Onion', 50), g('Curd, plain', 30), tsp(oil('andhra'), 2), tsp('Ghee', 2), g('Mint leaves', 3), g('Red chilli powder', 3), g('Salt', 3)]],
  ['Mushroom Biryani', 'andhra', [g('Mushroom, cooked', 100), g('Onion', 50), g('Curd, plain', 30), tsp(oil('andhra'), 2), g('Mint leaves', 3), g('Salt', 3)]],
  ['Khichdi', 'north', [g('Moong dal, cooked', 80), tsp('Ghee', 2), g('Cumin seeds', 1), g('Turmeric powder', 1), g('Salt', 2)]],
  ['Vegetable Khichdi', 'north', [g('Moong dal, cooked', 70), g('Mixed vegetables, frozen cooked', 60), tsp('Ghee', 2), g('Cumin seeds', 1), g('Salt', 2)]],
  ['Bisi Bele Bath', 'karnataka', [g('Toor dal, cooked', 80), g('Mixed vegetables, frozen cooked', 60), g('Tamarind', 8), tsp('Ghee', 2), g('Red chilli powder', 3), g('Salt', 2)]],
  ['Pongal', 'tamil', [g('Moong dal, cooked', 80), tsp('Ghee', 3), g('Black pepper', 1), g('Cumin seeds', 1), g('Cashew nuts, raw', 8), g('Salt', 2)]],
  ['Sweet Pongal', 'tamil', [g('Moong dal, cooked', 60), g('Jaggery', 50), tsp('Ghee', 3), g('Cashew nuts, raw', 8), g('Cardamom', 1)]],
  ['Fried Rice', 'chinese', [g('Carrot', 20), g('Cabbage', 20), g('Spring onion', 10), g('Soy sauce', 6), tsp(oil('chinese'), 2), g('Salt', 1)]],
  ['Egg Fried Rice', 'chinese', [g('Egg, scrambled', 60), g('Carrot', 20), g('Spring onion', 10), g('Soy sauce', 6), tsp(oil('chinese'), 2)]],
  ['Schezwan Fried Rice', 'chinese', [g('Carrot', 20), g('Cabbage', 20), g('Soy sauce', 8), g('Red chilli powder', 3), g('Garlic', 5), tsp(oil('chinese'), 3)]],
  ['Mushroom Fried Rice', 'chinese', [g('Mushroom, cooked', 60), g('Spring onion', 10), g('Soy sauce', 6), tsp(oil('chinese'), 2)]],
  ['Mango Rice', 'karnataka', [g('Mango', 60), g('Peanuts, raw', 10), g('Mustard seeds', 1), tsp(oil('karnataka'), 2), g('Curry leaves', 1)]],
  ['Pudina Rice', 'north', [g('Mint leaves', 20), g('Green chilli', 4), tsp(oil('north'), 2), g('Cumin seeds', 1), g('Salt', 2)]], ['Palak Rice', 'north', [g('Spinach', 100), g('Garlic', 3), tsp(oil('north'), 2), g('Cumin seeds', 1), g('Salt', 2)]],
  ['Beetroot Rice', 'karnataka', [g('Beetroot', 70), g('Onion', 30), tsp(oil('karnataka'), 2), g('Mustard seeds', 1)]], ['Carrot Rice', 'karnataka', [g('Carrot', 70), g('Onion', 30), tsp(oil('karnataka'), 2), g('Mustard seeds', 1)]],
  ['Sambar Rice', 'tamil', [g('Toor dal, cooked', 80), g('Mixed vegetables, frozen cooked', 50), g('Tamarind', 6), tsp('Ghee', 1), g('Salt', 2)]],
  ['Rasam Rice', 'tamil', [g('Tomato', 60), g('Tamarind', 6), g('Toor dal, cooked', 30), g('Black pepper', 1), g('Cumin seeds', 1), g('Salt', 2), g('Water', 150)]],
  ['Pulihora', 'andhra', [g('Tamarind', 15), g('Peanuts, raw', 10), tsp(oil('andhra'), 3), g('Curry leaves', 1), g('Turmeric powder', 1)]],
  ['Daddojanam', 'andhra', [g('Curd, plain', 120), g('Pomegranate', 15), g('Mustard seeds', 1), g('Curry leaves', 1), g('Green chilli', 3)]],
  ['Egg Rice', 'andhra', [g('Egg, scrambled', 60), g('Onion', 30), tsp(oil('andhra'), 2), g('Red chilli powder', 2), g('Salt', 2)]],
  ['Chicken Rice Bowl', 'global', [g('Chicken breast, cooked', 100), g('Carrot', 20), g('Peas, green, cooked', 30), tsp('Olive oil', 1), g('Salt', 1)]],
  ['Rice and Dal', 'north', [g('Toor dal, cooked', 150), tsp('Ghee', 1)]], ['Rajma Chawal', 'punjab', [g('Rajma, cooked', 150), g('Onion', 30), g('Tomato', 40), tsp(oil('punjab'), 2)]],
  ['Chole Chawal', 'punjab', [g('Chana, cooked', 150), g('Onion', 30), g('Tomato', 40), tsp(oil('punjab'), 2)]], ['Kadhi Chawal', 'gujarat', [g('Curd, plain', 100), g('Besan, gram flour', 15), tsp(oil('gujarat'), 1), g('Cumin seeds', 1)]]];
for (const [n, r, extra] of RICE) {
  const fried = /Fried Rice/.test(n);
  add(n, { c: 'rice_dish', r, cuisine: '', u: ['plate', 250], items: [g('Rice, white, cooked', fried ? 200 : 180), ...extra] });
  if (!/Rice and Dal|Chawal|Pongal/.test(n)) add(`${n} (brown rice)`, { c: 'rice_dish', r, cuisine: '', u: ['plate', 250], items: [g('Rice, brown, cooked', fried ? 200 : 180), ...extra] });
}
add('Brown Rice and Dal', { c: 'rice_dish', r: 'global', cuisine: '', u: ['plate', 250], items: [g('Rice, brown, cooked', 180), g('Toor dal, cooked', 150)] });
add('Quinoa Pulao', { c: 'rice_dish', r: 'global', cuisine: '', u: ['plate', 250], items: [g('Quinoa, cooked', 180), g('Mixed vegetables, frozen cooked', 80), tsp('Olive oil', 1), g('Cumin seeds', 1), g('Salt', 2)] });
