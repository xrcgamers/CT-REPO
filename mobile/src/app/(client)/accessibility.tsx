
import { ActivityIndicator, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { ScreenHeader } from '@/features/client/components/ScreenHeader';
import { mobileTheme as theme } from '@/design';
import { useAccessibility } from '@/context/accessibility-context';
export default function AccessibilityScreen(){
 const {preferences:prefs,ready,setPreference}=useAccessibility();
 return <ScrollView style={styles.screen} contentContainerStyle={styles.content}><ScreenHeader title="Accessibility" subtitle="Adjust Caretake to make important care information easier to use."/>
 {!ready?<ActivityIndicator color={theme.colors.primary}/>:<>
 <Text style={styles.section}>Display</Text><Row title="Larger interface text" detail="Use larger text in supported Caretake screens." value={prefs.largeText} onChange={v=>void setPreference('largeText',v)}/>
 <Row title="Higher contrast" detail="Increase visual separation for important controls." value={prefs.highContrast} onChange={v=>void setPreference('highContrast',v)}/>
 <Text style={styles.section}>Motion & assistance</Text><Row title="Reduce motion" detail="Reduce decorative movement and pulsing where supported." value={prefs.reduceMotion} onChange={v=>void setPreference('reduceMotion',v)}/>
 <Row title="Extra screen-reader hints" detail="Provide additional spoken guidance for important actions." value={prefs.screenReaderHints} onChange={v=>void setPreference('screenReaderHints',v)}/>
 <View style={styles.note}><Text style={styles.noteTitle}>PWD accessibility</Text><Text style={styles.detail}>These preferences are stored on this device. Caretake should never require you to disclose a disability to use accessibility features.</Text></View>
 </>}</ScrollView>
}
function Row({title,detail,value,onChange}:{title:string;detail:string;value:boolean;onChange:(v:boolean)=>void}){return <View style={styles.row}><View style={{flex:1}}><Text style={styles.title}>{title}</Text><Text style={styles.detail}>{detail}</Text></View><Switch value={value} onValueChange={onChange}/></View>}
const styles=StyleSheet.create({
screen:{flex:1,backgroundColor:theme.colors.background},
content:{paddingBottom:80},
section:{...theme.typography.headline,marginHorizontal:20,marginTop:18,marginBottom:8,color:theme.colors.text},
row:{marginHorizontal:20,marginBottom:10,padding:16,borderRadius:theme.radius.md,backgroundColor:theme.colors.surface,borderWidth:1,borderColor:theme.colors.border,flexDirection:'row',alignItems:'center',gap:12},
title:{...theme.typography.bodyMedium,color:theme.colors.text},
detail:{...theme.typography.caption,color:theme.colors.textSecondary,marginTop:4},
note:{margin:20,padding:16,borderRadius:theme.radius.md,backgroundColor:theme.colors.primarySoft},
noteTitle:{...theme.typography.headline,color:theme.colors.primaryDark}
});
