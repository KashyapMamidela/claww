// Tiffin: dosa, idli, uttapam, upma, poha, chilla, eggs, porridge.
import { add, g, tsp, oil } from './core.mjs';

const DOSA = [['Plain', []], ['Masala', [g('Potato', 100), g('Onion', 40)]], ['Onion', [g('Onion', 60)]], ['Egg', [g('Egg, whole', 50)]], ['Paneer', [g('Paneer', 50)]], ['Cheese', [g('Cheddar cheese', 30)]],
  ['Ghee Roast', [tsp('Ghee', 3)]], ['Podi', [g('Sesame seeds', 5), g('Red chilli powder', 2), tsp(oil('andhra'), 1)]], ['Mysore Masala', [g('Potato', 100), g('Onion', 40), g('Red chilli powder', 3), g('Tomato', 20)]], ['Set', []],
  ['Rava', [g('Rava, semolina', 40), g('Onion', 20)]], ['Rava Masala', [g('Rava, semolina', 40), g('Potato', 80)]], ['Oats', [g('Oats, rolled', 40)]], ['Ragi', [g('Ragi flour', 40)]], ['Neer', []],
  ['Chicken Keema', [g('Chicken breast, cooked', 60)]], ['Veg Mixed', [g('Mixed vegetables, frozen cooked', 80)]], ['Spinach', [g('Spinach', 60)]], ['Beetroot', [g('Beetroot', 60)]]];
for (const [f, items] of DOSA) {
  add(`${f} Dosa`, { c: 'tiffin', r: 'tamil', cuisine: 'South Indian', u: ['piece', 120], al: [`${f.toLowerCase()} dosai`, `${f.toLowerCase()} dose`], items: [g('Rice flour', 40), g('Urad dal, raw', 15), tsp(oil('tamil'), 2), g('Salt', 1), g('Water', 50), ...items] });
  if (!/Set|Neer|Rava|Oats|Ragi/.test(f)) add(`${f} Uttapam`, { c: 'tiffin', r: 'tamil', cuisine: 'South Indian', u: ['piece', 130], items: [g('Rice flour', 45), g('Urad dal, raw', 15), g('Onion', 30), g('Tomato', 20), g('Green chilli', 3), tsp(oil('tamil'), 2), g('Salt', 1), ...items] });
}
const T = (n, items, r, u = 'plate', ug = 180) => add(n, { c: 'tiffin', r, cuisine: '', u: [u, ug], items });
T('Idli', [g('Rice flour', 30), g('Urad dal, raw', 10), g('Salt', 1), g('Water', 40)], 'tamil', 'piece', 50);
T('Rava Idli', [g('Rava, semolina', 35), g('Curd, plain', 20), g('Mustard seeds', 1), g('Salt', 1)], 'karnataka', 'piece', 60);
T('Ragi Idli', [g('Ragi flour', 30), g('Urad dal, raw', 10), g('Salt', 1)], 'karnataka', 'piece', 55); T('Oats Idli', [g('Oats, rolled', 30), g('Urad dal, raw', 10), g('Salt', 1)], 'tamil', 'piece', 55);
T('Mini Idli in Sambar', [g('Rice flour', 30), g('Urad dal, raw', 10), g('Toor dal, cooked', 60), g('Tamarind', 4), g('Salt', 1)], 'tamil');
T('Fried Idli', [g('Rice flour', 30), g('Urad dal, raw', 10), tsp(oil('tamil'), 3), g('Red chilli powder', 2)], 'tamil');
T('Medu Vada', [g('Urad dal, raw', 45), g('Green chilli', 3), g('Curry leaves', 1), tsp(oil('tamil'), 6), g('Salt', 1)], 'tamil', 'piece', 50);
T('Sambar Vada', [g('Urad dal, raw', 45), tsp(oil('tamil'), 6), g('Toor dal, cooked', 80), g('Tamarind', 5), g('Salt', 2)], 'tamil');
T('Curd Vada', [g('Urad dal, raw', 45), tsp(oil('tamil'), 6), g('Curd, plain', 100), g('Salt', 1)], 'tamil');
T('Upma', [g('Rava, semolina', 50), g('Onion', 30), tsp(oil('karnataka'), 2), g('Mustard seeds', 1), g('Curry leaves', 1), g('Green chilli', 3), g('Salt', 2), g('Water', 120)], 'karnataka');
T('Vegetable Upma', [g('Rava, semolina', 50), g('Mixed vegetables, frozen cooked', 50), g('Onion', 25), tsp(oil('karnataka'), 2), g('Mustard seeds', 1), g('Salt', 2)], 'karnataka');
T('Semiya Upma', [g('Vermicelli, dry', 50), g('Onion', 30), tsp(oil('tamil'), 2), g('Mustard seeds', 1), g('Curry leaves', 1), g('Salt', 2)], 'tamil');
T('Oats Upma', [g('Oats, rolled', 45), g('Onion', 25), g('Carrot', 20), tsp(oil('karnataka'), 1), g('Mustard seeds', 1), g('Salt', 2)], 'karnataka');
T('Poha', [g('Poha, flattened rice', 55), g('Onion', 35), g('Peanuts, raw', 10), tsp(oil('maharashtra'), 2), g('Turmeric powder', 1), g('Lemon juice', 5), g('Salt', 2)], 'maharashtra');
T('Aloo Poha', [g('Poha, flattened rice', 55), g('Potato', 50), g('Onion', 30), g('Peanuts, raw', 10), tsp(oil('maharashtra'), 2), g('Salt', 2)], 'maharashtra');
T('Egg Poha', [g('Poha, flattened rice', 55), g('Egg, scrambled', 60), g('Onion', 30), tsp(oil('maharashtra'), 2)], 'maharashtra');
T('Sabudana Khichdi', [g('Sabudana', 50), g('Potato', 40), g('Peanuts, raw', 20), tsp('Ghee', 2), g('Cumin seeds', 1), g('Salt', 2)], 'maharashtra');
T('Sabudana Vada', [g('Sabudana', 40), g('Potato', 40), g('Peanuts, raw', 15), tsp(oil('maharashtra'), 6), g('Salt', 1)], 'maharashtra', 'piece', 50);
T('Dhokla', [g('Besan, gram flour', 50), g('Curd, plain', 30), g('Sugar', 5), g('Mustard seeds', 1), tsp(oil('gujarat'), 1), g('Salt', 1)], 'gujarat');
T('Khaman', [g('Besan, gram flour', 50), g('Lemon juice', 5), g('Sugar', 5), tsp(oil('gujarat'), 1), g('Salt', 1)], 'gujarat');
T('Handvo', [g('Rice, white, raw', 30), g('Toor dal, raw', 15), g('Bottle gourd', 60), tsp(oil('gujarat'), 2), g('Salt', 1)], 'gujarat');
T('Khandvi', [g('Besan, gram flour', 40), g('Curd, plain', 60), tsp(oil('gujarat'), 1), g('Mustard seeds', 1)], 'gujarat');
T('Misal Pav', [g('Moong sprouts', 80), g('Onion', 30), g('Tomato', 30), tsp(oil('maharashtra'), 2), g('Bread, white', 56), g('Red chilli powder', 3)], 'maharashtra');
T('Pav Bhaji', [g('Potato', 80), g('Cauliflower', 40), g('Green peas, raw', 30), g('Tomato', 50), g('Butter', 12), g('Bread, white', 56), g('Onion', 30), g('Salt', 2)], 'maharashtra');
T('Vada Pav', [g('Potato', 70), g('Besan, gram flour', 15), tsp(oil('maharashtra'), 5), g('Bread, white', 45), g('Green chilli', 3), g('Salt', 1)], 'maharashtra', 'piece', 130);
T('Puttu with Kadala', [g('Rice flour', 60), g('Coconut, fresh', 30), g('Chana, cooked', 100), g('Onion', 30), tsp(oil('kerala'), 1)], 'kerala');
T('Idiyappam', [g('Rice flour', 60), g('Coconut, fresh', 15), g('Salt', 1)], 'kerala');
T('Appam with Stew', [g('Rice flour', 40), g('Coconut milk', 80), g('Potato', 50), g('Carrot', 30), g('Onion', 30), tsp(oil('kerala'), 1)], 'kerala');
T('Bonda', [g('Besan, gram flour', 30), g('Potato', 60), tsp(oil('andhra'), 5), g('Green chilli', 3), g('Salt', 1)], 'andhra', 'piece', 50);
T('Mirchi Bajji', [g('Green chilli', 40), g('Besan, gram flour', 25), tsp(oil('andhra'), 5), g('Salt', 1)], 'andhra', 'piece', 40);
T('Punugulu', [g('Rice flour', 30), g('Urad dal, raw', 20), tsp(oil('andhra'), 5), g('Green chilli', 3), g('Salt', 1)], 'andhra');
T('Pongal Vada', [g('Moong dal, cooked', 80), g('Rice, white, cooked', 80), tsp('Ghee', 2), tsp(oil('tamil'), 3), g('Black pepper', 1)], 'tamil');
T('Kuzhi Paniyaram', [g('Rice flour', 40), g('Urad dal, raw', 12), g('Onion', 20), tsp(oil('tamil'), 3), g('Salt', 1)], 'tamil');
T('Aloo Bonda', [g('Potato', 80), g('Besan, gram flour', 25), tsp(oil('tamil'), 5), g('Salt', 1)], 'tamil', 'piece', 50);
T('Banana Bajji', [g('Raw banana', 80), g('Besan, gram flour', 25), tsp(oil('tamil'), 5), g('Salt', 1)], 'tamil', 'piece', 50);
T('Egg Bhurji with Pav', [g('Egg, scrambled', 120), g('Onion', 40), g('Tomato', 30), tsp(oil('maharashtra'), 2), g('Bread, white', 56)], 'maharashtra');
T('Masala Omelette', [g('Egg, whole', 100), g('Onion', 25), g('Tomato', 20), g('Green chilli', 3), tsp(oil('street'), 2), g('Salt', 1)], 'street');
T('Plain Omelette', [g('Egg, whole', 100), tsp(oil('street'), 2), g('Salt', 1)], 'street'); T('Cheese Omelette', [g('Egg, whole', 100), g('Cheddar cheese', 25), g('Butter', 5), g('Salt', 1)], 'global');
T('Boiled Eggs (2)', [g('Egg, boiled', 100)], 'global'); T('Egg White Omelette', [g('Egg white', 100), g('Onion', 20), g('Spinach', 20), tsp('Olive oil', 1)], 'global');
T('Egg Curry with Rice', [g('Egg, boiled', 100), g('Onion', 50), g('Tomato', 50), tsp(oil('north'), 3), g('Rice, white, cooked', 150), g('Salt', 2)], 'north');
T('Muesli with Milk', [g('Oats, rolled', 40), g('Milk, toned (2%)', 150), g('Raisins', 10), g('Almonds', 8)], 'global');
T('Oats with Milk', [g('Oats, rolled', 40), g('Milk, toned (2%)', 200), g('Sugar', 4)], 'global'); T('Oats with Banana', [g('Oats, rolled', 40), g('Milk, toned (2%)', 200), g('Banana', 100)], 'global');
T('Overnight Oats', [g('Oats, rolled', 40), g('Curd, plain', 80), g('Chia seeds', 8), g('Apple', 60), g('Honey', 7)], 'global');
T('Cornflakes with Milk', [g('Cornflakes', 35), g('Milk, toned (2%)', 150), g('Sugar', 4)], 'global');
T('Daliya Porridge', [g('Dalia, broken wheat', 45), g('Milk, toned (2%)', 150), g('Jaggery', 10)], 'north');
T('Vegetable Daliya', [g('Dalia, broken wheat', 50), g('Mixed vegetables, frozen cooked', 60), tsp(oil('north'), 1), g('Salt', 2)], 'north');
T('Ragi Porridge', [g('Ragi flour', 30), g('Milk, toned (2%)', 150), g('Jaggery', 10)], 'karnataka'); T('Ragi Mudde', [g('Ragi flour', 80), g('Water', 150)], 'karnataka');
T('Besan Chilla', [g('Besan, gram flour', 45), g('Onion', 25), g('Tomato', 20), tsp(oil('north'), 2), g('Salt', 1)], 'north', 'piece', 100);
T('Moong Dal Chilla', [g('Moong dal, raw', 45), g('Onion', 20), g('Green chilli', 3), tsp(oil('north'), 2), g('Salt', 1)], 'north', 'piece', 100);
T('Paneer Chilla', [g('Besan, gram flour', 40), g('Paneer', 40), tsp(oil('north'), 2), g('Salt', 1)], 'north', 'piece', 110);
