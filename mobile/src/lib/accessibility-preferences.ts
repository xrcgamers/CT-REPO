import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
export type AccessibilityPreferences={largeText:boolean;reduceMotion:boolean;highContrast:boolean;screenReaderHints:boolean};
const KEY='caretake_accessibility_preferences_v1';
export const DEFAULT_ACCESSIBILITY:AccessibilityPreferences={largeText:false,reduceMotion:false,highContrast:false,screenReaderHints:true};
export async function loadAccessibilityPreferences(){
 try{const raw=Platform.OS==='web'?globalThis.localStorage?.getItem(KEY):await SecureStore.getItemAsync(KEY);return raw?{...DEFAULT_ACCESSIBILITY,...JSON.parse(raw)}:DEFAULT_ACCESSIBILITY;}catch{return DEFAULT_ACCESSIBILITY;}
}
export async function saveAccessibilityPreferences(value:AccessibilityPreferences){
 const raw=JSON.stringify(value);if(Platform.OS==='web'){globalThis.localStorage?.setItem(KEY,raw);return;}await SecureStore.setItemAsync(KEY,raw);
}
