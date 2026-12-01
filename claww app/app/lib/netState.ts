// v2 plan 3 fixes: whether the phone is offline right now, kept up to date from NetInfo. Read by the Supabase client's fetch.
import NetInfo from '@react-native-community/netinfo';

let offline = false;
NetInfo.addEventListener((state) => {
  offline = state.isConnected === false;
});

export const isOfflineNow = (): boolean => offline;
