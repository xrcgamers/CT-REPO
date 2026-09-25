import { useCaretakeTheme } from '@/hooks/use-caretake-theme';
import { useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAuth } from '@/context/auth-context';
import { ScreenHeader } from '@/features/client/components/ScreenHeader';
import { getUserErrorMessage } from '@/lib/user-error';
export default function ProfileScreen(){
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
 const {session,updateProfile}=useAuth();const user=session?.user as any;const [firstName,setFirstName]=useState(user?.firstName??'');const [lastName,setLastName]=useState(user?.lastName??'');const [saving,setSaving]=useState(false);const [message,setMessage]=useState('');const [error,setError]=useState('');
 async function save(){if(firstName.trim().length<2||lastName.trim().length<2){setError('Enter your first and last name before saving.');return;}setSaving(true);setError('');setMessage('');try{await updateProfile({firstName:firstName.trim(),lastName:lastName.trim()});setMessage('Your profile was updated.');}catch(e:unknown){setError(getUserErrorMessage(e,'We could not update your profile. Please try again.'));}finally{setSaving(false)}}
 return <ScrollView style={styles.screen} contentContainerStyle={styles.content}><ScreenHeader title="Profile" subtitle="View and update your personal information."/><Pressable accessibilityRole="button" onPress={()=>router.replace('/(client)/account' as any)} style={styles.backButton}><Text style={styles.backButtonText}>← Back to Account</Text></Pressable>
 <View style={styles.card}><Text style={styles.label}>First name</Text><TextInput value={firstName} onChangeText={setFirstName} style={styles.input} placeholder="First name" placeholderTextColor={theme.colors.textSecondary}/><Text style={styles.label}>Last name</Text><TextInput value={lastName} onChangeText={setLastName} style={styles.input} placeholder="Last name" placeholderTextColor={theme.colors.textSecondary}/>
 <Text style={styles.label}>Phone</Text><Text style={styles.readonly}>{user?.phone||'Phone number required'}</Text><Text style={styles.helper}>Your phone number is required for Caretake account security and care coordination.</Text>
 {user?.email?<><Text style={styles.label}>Email</Text><Text style={styles.readonly}>{user.email}</Text></>:null}</View>
 {error?<Text style={styles.error}>{error}</Text>:null}{message?<Text style={styles.success}>{message}</Text>:null}
 <Pressable onPress={()=>void save()} disabled={saving} style={styles.button}>{saving?<ActivityIndicator color={theme.colors.surface}/>:<Text style={styles.buttonText}>Save Profile</Text>}</Pressable></ScrollView>
}
function createStyles(theme: ReturnType<typeof useCaretakeTheme>) { return StyleSheet.create({
screen:{flex:1,backgroundColor:theme.colors.background},
content:{padding:20,paddingBottom:80},
backButton:{alignSelf:'flex-start',minHeight:theme.touch.minimum,justifyContent:'center',marginBottom:12},
backButtonText:{...theme.typography.button,color:theme.colors.primary},
card:{padding:18,borderRadius:theme.radius.lg,backgroundColor:theme.colors.surface,borderWidth:1,borderColor:theme.colors.border},
label:{...theme.typography.label,color:theme.colors.text,marginBottom:7,marginTop:14},
input:{...theme.typography.body,color:theme.colors.text,backgroundColor:theme.colors.background,borderWidth:1,borderColor:theme.colors.border,borderRadius:theme.radius.sm,padding:13},
readonly:{...theme.typography.bodyMedium,color:theme.colors.text},
helper:{...theme.typography.caption,color:theme.colors.textSecondary,marginTop:5},
error:{...theme.typography.body,color:theme.colors.danger,marginTop:16},
success:{...theme.typography.body,color:theme.colors.success,marginTop:16},
button:{minHeight:theme.touch.comfortable,borderRadius:theme.radius.md,backgroundColor:theme.colors.primary,alignItems:'center',justifyContent:'center',marginTop:24},
buttonText:{...theme.typography.button,color:theme.colors.textInverse}
}); }