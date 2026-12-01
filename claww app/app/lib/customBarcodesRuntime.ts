// v2 plan 3 (BC2): AsyncStorage bound to the pure helpers in customBarcodes.ts.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getCustomBarcode as get, saveCustomBarcode as save, type CustomLabel } from './customBarcodes';

export const getCustomBarcode = (code: string) => get(AsyncStorage, code);
export const saveCustomBarcode = (code: string, label: CustomLabel) => save(AsyncStorage, code, label);
export type { CustomLabel };
