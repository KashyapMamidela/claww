// D7: "Log it again?" when the same meal type was logged a moment ago. One shared question for every logging path.

import { Alert } from 'react-native';
import { loggedJustNow } from './nutritionLogic';

type Row = { meal_type: string | null; logged_at: string; plan_status?: string | null };

/** Resolves true when it is fine to log: nothing of that type in the last 5 minutes, or the person said yes. */
export function confirmLogAgain(meals: Row[], mealType: string): Promise<boolean> {
  if (!loggedJustNow(meals, mealType)) return Promise.resolve(true);
  return new Promise((resolve) => {
    Alert.alert('Log it again?', `You logged ${mealType.toLowerCase()} a moment ago.`, [
      { text: 'No', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Log it again', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}
