import { PropsWithChildren } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { accessibilityHint, useAccessibility } from '@/context/accessibility-context';
import { useCaretakeTheme } from '@/hooks/use-caretake-theme';
export function AccessiblePressable({children,label,hint,style,...props}:PropsWithChildren<PressableProps&{label:string;hint?:string}>){
 const {preferences,borderWidth}=useAccessibility();
 const theme=useCaretakeTheme();
 return <Pressable {...props} accessibilityRole={props.accessibilityRole??'button'} accessibilityLabel={label} accessibilityHint={hint?accessibilityHint(preferences.screenReaderHints,hint):undefined}
 style={state=>{const base=typeof style==='function'?style(state):style;return [base,preferences.contrast!=='STANDARD'&&{borderWidth,borderColor:theme.colors.text}] as StyleProp<ViewStyle>}}>{children}</Pressable>;
}
