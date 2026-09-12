import { createContext, PropsWithChildren, useContext, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { DEFAULT_ACCESSIBILITY, loadAccessibilityPreferences, saveAccessibilityPreferences, type AccessibilityPreferences } from '@/lib/accessibility-preferences';

type Value={preferences:AccessibilityPreferences;ready:boolean;setPreference:<K extends keyof AccessibilityPreferences>(key:K,value:AccessibilityPreferences[K])=>Promise<void>;textScale:number;borderWidth:number};
const Context=createContext<Value|null>(null);
export function AccessibilityProvider({children}:PropsWithChildren){
 const [preferences,setPreferences]=useState(DEFAULT_ACCESSIBILITY);const [ready,setReady]=useState(false);
 useEffect(()=>{void loadAccessibilityPreferences().then(v=>{setPreferences(v);setReady(true)})},[]);
 async function setPreference<K extends keyof AccessibilityPreferences>(key:K,value:AccessibilityPreferences[K]){const next={...preferences,[key]:value};setPreferences(next);await saveAccessibilityPreferences(next);}
 const value=useMemo(()=>({preferences,ready,setPreference,textScale:preferences.largeText?1.16:1,borderWidth:preferences.highContrast?2:1}),[preferences,ready]);
 return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useAccessibility(){const value=useContext(Context);if(!value)throw new Error('useAccessibility must be used inside AccessibilityProvider');return value;}
export function accessibilityHint(enabled:boolean,hint:string){return enabled?hint:undefined;}
