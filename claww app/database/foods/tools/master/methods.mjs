// Plan 5b task 4: which cooking method a breakdown row has (optional `method` column of breakdowns.csv / dish_items.csv).
// boiled: dry grain or pulse that swells in water; steamed: batter or dry rice and dal ground for it; fried: frying oil and the item;
// syrup: the sugar and water of the syrup a sweet soaks in; none: everything else. Weights and absorption live in recipeMath.ts.
const BATTER_DISH = /idli|idly|dosa|dhokla|khaman|appam|uttapam|uttappam|idiyappam|puttu|handvo|pesarattu|paniyaram/i;
const FRIED_DISH = /pakora|pakoda|pakode|bajji|bhajji|bhaji\b|bonda|vada\b|vadai|samosa|puri\b|poori|kachori|cutlet|kofta|fritter|fried|tikki|mirchi|kebab|nugget|french fries|chips|bhatura|bhature|kulcha fried|mathri/i;
const SYRUP_DISH = /gulab jamun|jalebi|rasgulla|rasmalai|malpua|imarti|balushahi|gulabjamun/i;
const DRY_GRAIN = /^(Rice, (white|brown), raw|Rava|Poha|Oats, rolled|Vermicelli, dry|Chinese noodles, dry|Dalia|Sabudana)/i;
const DRY_PULSE = /^(Toor dal|Moong dal|Masoor dal|Urad dal|Chana, chickpeas raw|Rajma, kidney beans raw)[^,]*, raw|^(Chana, chickpeas raw|Rajma, kidney beans raw)/i;
// Sweets and dry snacks made from raw grain are cooked in fat or sugar, not water: no swelling.
const DRY_COOKED = /halwa|laddu|ladoo|burfi|barfi|chikki|cake|cookie|biscuit|granola|muesli|bar\b|chivda|mixture|roasted|kheer|payasam/i;
const IS_OIL = /^(Oil\b|Ghee$|Butter$|Peanut oil|Olive oil)/i;
const IS_SYRUP = /^(Sugar|Brown sugar|Jaggery|Water)$/i;

/** @returns {'boiled'|'steamed'|'fried'|'syrup'|'none'} */
export function methodFor(dishName, ingredientName) {
  if (SYRUP_DISH.test(dishName) && IS_SYRUP.test(ingredientName)) return 'syrup';
  if (FRIED_DISH.test(dishName) && IS_OIL.test(ingredientName)) return 'fried';
  const dry = DRY_GRAIN.test(ingredientName) || DRY_PULSE.test(ingredientName);
  if (dry && DRY_COOKED.test(dishName)) return 'none';
  if ((BATTER_DISH.test(dishName) || FRIED_DISH.test(dishName)) && (DRY_GRAIN.test(ingredientName) || DRY_PULSE.test(ingredientName))) return 'steamed';
  if (DRY_GRAIN.test(ingredientName) || DRY_PULSE.test(ingredientName)) return 'boiled';
  return 'none';
}
export const isBatterDish = (dishName) => BATTER_DISH.test(dishName) || FRIED_DISH.test(dishName);
