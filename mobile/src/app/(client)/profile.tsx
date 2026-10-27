
import { useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAuth } from '@/context/auth-context';
import { ScreenHeader } from '@/features/client/components/ScreenHeader';
import { useCaretakeTheme } from '@/hooks/use-caretake-theme';
import { getUserErrorMessage } from '@/lib/user-error';
import { startContactChange, verifyContactChange } from '@/lib/contact-change-api';

export default function ProfileScreen() {
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  const { session, updateProfile, refreshSession } = useAuth() as any;
  const user = session?.user as any;
  const [firstName, setFirstName] = useState(user?.firstName ?? '');
  const [lastName, setLastName] = useState(user?.lastName ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [channel, setChannel] = useState<'PHONE'|'EMAIL'|null>(null);
  const [contactValue, setContactValue] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [code, setCode] = useState('');

  const firstError = firstName.trim().length < 2 ? 'First name must contain at least 2 characters.' : '';
  const lastError = lastName.trim().length < 2 ? 'Last name must contain at least 2 characters.' : '';
  const contactError = channel === 'PHONE'
    ? (!/^(07\d{8}|2567\d{8}|\+2567\d{8})$/.test(contactValue.replace(/[\s()-]/g,'')) ? 'Enter a valid Ugandan phone number.' : '')
    : channel === 'EMAIL'
      ? (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactValue.trim()) ? 'Enter a valid email address.' : '')
      : '';

  async function saveNames() {
    if (firstError || lastError) return;
    setSaving(true); setError(''); setMessage('');
    try {
      await updateProfile({ firstName: firstName.trim(), lastName: lastName.trim() });
      setMessage('Your profile was updated.');
    } catch (e) { setError(getUserErrorMessage(e, 'We could not update your profile.')); }
    finally { setSaving(false); }
  }

  async function sendCode() {
    if (!channel || contactError) return;
    setSaving(true); setError(''); setMessage('');
    try {
      const response = await startContactChange(channel, contactValue.trim());
      setChallengeId(response.data.challengeId);
      setMessage(response.message);
    } catch (e) { setError(getUserErrorMessage(e, 'We could not send a verification code.')); }
    finally { setSaving(false); }
  }

  async function verifyCode() {
    if (!/^\d{6}$/.test(code)) { setError('Enter the 6-digit verification code.'); return; }
    setSaving(true); setError(''); setMessage('');
    try {
      const response = await verifyContactChange(challengeId, code);
      setMessage(response.message);
      setChannel(null); setContactValue(''); setChallengeId(''); setCode('');
      if (typeof refreshSession === 'function') await refreshSession();
    } catch (e) { setError(getUserErrorMessage(e, 'We could not verify that code.')); }
    finally { setSaving(false); }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <ScreenHeader title="Profile" subtitle="View and update your personal information." backTo="/(client)/account" />
      <View style={styles.photoCard}>
        {user?.profilePhoto ? <Image source={{ uri: user.profilePhoto }} style={styles.photo} /> : <View style={styles.photoPlaceholder}><Text style={styles.photoInitial}>{String(user?.firstName || '?').slice(0,1).toUpperCase()}</Text></View>}
        <View style={{ flex: 1 }}><Text style={styles.sectionTitle}>Profile photo</Text><Text style={styles.helper}>Optional for client accounts.</Text></View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Personal details</Text>
        <Text style={styles.label}>First name</Text><TextInput value={firstName} onChangeText={setFirstName} style={[styles.input, firstError ? styles.inputError : null]} placeholder="First name" placeholderTextColor={theme.colors.textSecondary}/>{firstError ? <Text style={styles.inlineError}>{firstError}</Text> : null}
        <Text style={styles.label}>Last name</Text><TextInput value={lastName} onChangeText={setLastName} style={[styles.input, lastError ? styles.inputError : null]} placeholder="Last name" placeholderTextColor={theme.colors.textSecondary}/>{lastError ? <Text style={styles.inlineError}>{lastError}</Text> : null}
        <Pressable disabled={saving || !!firstError || !!lastError} onPress={() => void saveNames()} style={[styles.button, (saving || !!firstError || !!lastError) && styles.disabled]}>{saving ? <ActivityIndicator color={theme.colors.textInverse}/> : <Text style={styles.buttonText}>Save name</Text>}</Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Contact information</Text>
        <Text style={styles.label}>Phone</Text><Text style={styles.readonly}>{user?.phone || 'Not added'}</Text>
        <Text style={styles.label}>Email</Text><Text style={styles.readonly}>{user?.email || 'Not added'}</Text>
        {!channel ? <View style={styles.row}>
          <Pressable style={styles.secondary} onPress={() => { setChannel('PHONE'); setContactValue(user?.phone ?? ''); setChallengeId(''); setCode(''); }}><Text style={styles.secondaryText}>Change phone</Text></Pressable>
          <Pressable style={styles.secondary} onPress={() => { setChannel('EMAIL'); setContactValue(user?.email ?? ''); setChallengeId(''); setCode(''); }}><Text style={styles.secondaryText}>Change email</Text></Pressable>
        </View> : <View style={styles.verifyBox}>
          <Text style={styles.sectionTitle}>Change {channel === 'PHONE' ? 'phone number' : 'email address'}</Text>
          <TextInput value={contactValue} onChangeText={setContactValue} autoCapitalize="none" keyboardType={channel === 'PHONE' ? 'phone-pad' : 'email-address'} style={[styles.input, contactError ? styles.inputError : null]} placeholder={channel === 'PHONE' ? '07XXXXXXXX' : 'name@example.com'} placeholderTextColor={theme.colors.textSecondary}/>
          {contactError ? <Text style={styles.inlineError}>{contactError}</Text> : null}
          {!challengeId ? <Pressable disabled={saving || !!contactError} style={[styles.button, (saving || !!contactError) && styles.disabled]} onPress={() => void sendCode()}><Text style={styles.buttonText}>Send verification code</Text></Pressable> : <>
            <Text style={styles.label}>Verification code</Text><TextInput value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} style={styles.input} placeholder="6-digit code" placeholderTextColor={theme.colors.textSecondary}/>
            <Pressable disabled={saving || !/^\d{6}$/.test(code)} style={[styles.button, (saving || !/^\d{6}$/.test(code)) && styles.disabled]} onPress={() => void verifyCode()}><Text style={styles.buttonText}>Verify and change</Text></Pressable>
          </>}
          <Pressable style={styles.secondary} onPress={() => { setChannel(null); setChallengeId(''); setCode(''); setContactValue(''); setError(''); }}><Text style={styles.secondaryText}>Cancel</Text></Pressable>
        </View>}
      </View>

      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {message ? <Text style={styles.success}>{message}</Text> : null}
    </ScrollView>
  );
}

function createStyles(theme: ReturnType<typeof useCaretakeTheme>) { return StyleSheet.create({
  screen:{flex:1,backgroundColor:theme.colors.background}, content:{padding:20,paddingBottom:90,gap:16},
  card:{padding:18,borderRadius:theme.radius.lg,backgroundColor:theme.colors.surface,borderWidth:1,borderColor:theme.colors.border},
  photoCard:{padding:18,borderRadius:theme.radius.lg,backgroundColor:theme.colors.surface,borderWidth:1,borderColor:theme.colors.border,flexDirection:'row',alignItems:'center',gap:14},
  photo:{width:72,height:72,borderRadius:36}, photoPlaceholder:{width:72,height:72,borderRadius:36,backgroundColor:theme.colors.primary,alignItems:'center',justifyContent:'center'}, photoInitial:{fontSize:28,fontWeight:'800',color:theme.colors.textInverse},
  sectionTitle:{...theme.typography.sectionTitle,color:theme.colors.text}, label:{...theme.typography.label,color:theme.colors.text,marginBottom:7,marginTop:14},
  input:{...theme.typography.body,color:theme.colors.text,backgroundColor:theme.colors.background,borderWidth:1,borderColor:theme.colors.border,borderRadius:theme.radius.sm,padding:13}, inputError:{borderColor:theme.colors.danger}, inlineError:{...theme.typography.caption,color:theme.colors.danger,marginTop:6},
  readonly:{...theme.typography.bodyMedium,color:theme.colors.text}, helper:{...theme.typography.caption,color:theme.colors.textSecondary,marginTop:5},
  button:{minHeight:theme.touch.comfortable,borderRadius:theme.radius.md,backgroundColor:theme.colors.primary,alignItems:'center',justifyContent:'center',marginTop:16,paddingHorizontal:16}, buttonText:{...theme.typography.button,color:theme.colors.textInverse}, disabled:{opacity:.5},
  secondary:{minHeight:46,borderRadius:theme.radius.md,borderWidth:1,borderColor:theme.colors.border,alignItems:'center',justifyContent:'center',paddingHorizontal:14,marginTop:12}, secondaryText:{...theme.typography.button,color:theme.colors.primary}, row:{flexDirection:'row',gap:10,flexWrap:'wrap'}, verifyBox:{marginTop:16,paddingTop:16,borderTopWidth:1,borderTopColor:theme.colors.border},
  error:{...theme.typography.body,color:theme.colors.danger}, success:{...theme.typography.body,color:theme.colors.success},
}); }
