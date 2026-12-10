// Plan 5b task 5: dishes the pre-review found missing (South and North Indian staples, Rajasthani classics). Items use the
// same ingredient names as the rest of the master list; cooked rice and dal are cooked weights, raw flour and oil are raw.
import { add, g, tsp, oil } from './core.mjs';

const A = (name, c, r, u, items, al = []) => add(name, { c, r, cuisine: '', u, items, al });

A('Steamed rice', 'rice_dish', 'south', ['plate', 200], [g('Rice, white, cooked', 200)], ['plain rice', 'white rice', 'boiled rice', 'rice plain', 'annam', 'chawal', 'plain steamed rice', 'steamed rice plain']);
A('Dal rice', 'rice_dish', 'andhra', ['plate', 300], [g('Rice, white, cooked', 160), g('Toor dal, cooked', 110), tsp('Ghee', 1), g('Salt', 1.5)], ['pappu annam', 'dal chawal', 'dal rice', 'pappu annam with ghee', 'dal and rice', 'dal bhat']);
A('Veg fried rice', 'rice_dish', 'chinese', ['plate', 300], [g('Rice, white, cooked', 200), g('Carrot', 25), g('Cabbage', 25), g('Green beans', 20), g('Spring onion', 10), tsp(oil('chinese'), 2), g('Soy sauce', 6), g('Salt', 1.5)], ['fried rice', 'vegetable fried rice', 'veg fry rice', 'chinese fried rice']);
A('Veg thali', 'plate', 'north', ['plate', 450], [g('Rice, white, cooked', 120), g('Wheat flour, atta', 40), g('Toor dal, cooked', 100), g('Mixed vegetables, frozen cooked', 80), g('Curd, plain', 80), g('Cucumber', 30), tsp('Oil, sunflower', 2)], ['veg meal', 'vegetarian thali', 'thali', 'meals', 'full meals']);
A('Kadhi chawal', 'plate', 'north', ['plate', 330], [g('Rice, white, cooked', 170), g('Curd, plain', 100), g('Besan, gram flour', 12), tsp('Oil, sunflower', 1), g('Turmeric powder', 1), g('Salt', 1.5), g('Water', 60)], ['kadhi rice', 'kadhi pakora rice', 'punjabi kadhi chawal']);
A('Ragi malt', 'drink', 'karnataka', ['glass', 250], [g('Ragi flour', 20), g('Milk, toned (2%)', 150), g('Jaggery', 8), g('Water', 80)], ['ragi java', 'ragi ambli', 'ragi porridge drink', 'ragi kanji']);
A('Dal baati churma', 'plate', 'rajasthan', ['plate', 380], [g('Wheat flour, atta', 70), g('Ghee', 20), g('Toor dal, cooked', 130), g('Sugar', 15), g('Besan, gram flour', 15), g('Water', 40)], ['dal bati churma', 'daal baati churma']);
A('Gatte ki sabzi', 'curry', 'rajasthan', ['katori', 150], [g('Besan, gram flour', 40), g('Curd, plain', 40), g('Oil, groundnut', 8), g('Onion', 15), g('Tomato', 15), g('Red chilli powder', 1.5), g('Turmeric powder', 1), g('Salt', 1.5)], ['gatte', 'gatta curry', 'besan gatte', 'gatte ka saag']);
A('Ker sangri', 'dry_veg', 'rajasthan', ['katori', 120], [g('Green beans', 70), g('Curd, plain', 25), g('Oil, groundnut', 8), g('Red chilli powder', 1.5), g('Salt', 1.5)], ['ker sangri sabzi', 'kair sangri', 'sangri ki sabzi']);
A('Bajre ki roti', 'bread', 'rajasthan', ['roti', 50], [g('Bajra, pearl millet', 40), g('Ghee', 3), g('Water', 25)], ['bajra roti', 'bajre ki rotla', 'sajje roti', 'sajja rotte']);
A('Laal maas', 'curry', 'rajasthan', ['katori', 150], [g('Mutton (goat), raw', 90), g('Oil, groundnut', 12), g('Curd, plain', 20), g('Onion', 20), g('Red chilli powder', 3), g('Garlic', 4), g('Salt', 1.5)], ['lal maas', 'laal maans', 'rajasthani laal maas']);
A('Pyaaz kachori', 'snack', 'rajasthan', ['piece', 70], [g('Maida', 35), g('Onion', 25), g('Besan, gram flour', 5), g('Oil, groundnut', 12), g('Red chilli powder', 1), g('Salt', 1)], ['onion kachori', 'pyaz kachori', 'pyaj kachori']);
A('Mirchi vada', 'snack', 'rajasthan', ['piece', 60], [g('Green chilli', 35), g('Besan, gram flour', 25), g('Potato, boiled', 20), g('Oil, groundnut', 12), g('Salt', 1)], ['mirchi bajji', 'mirchi bada', 'chilli bajji', 'jodhpuri mirchi vada']);
A('Egg puff', 'snack', 'south', ['piece', 90], [g('Maida', 40), g('Margarine', 15), g('Egg, boiled', 30), g('Onion', 15), g('Red chilli powder', 1), g('Salt', 1)], ['egg puffs', 'bakery egg puff']);
