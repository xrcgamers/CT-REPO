import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useCaretakeTheme } from '@/hooks/use-caretake-theme';
import {
  resetPassword,
  startPasswordRecovery,
  verifyPasswordRecovery,
} from '../../lib/auth-api';

type Step = 'IDENTIFIER' | 'CODE' | 'PASSWORD' | 'DONE';

export default function ForgotPasswordScreen() {
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  const [step, setStep] = useState<Step>('IDENTIFIER');
  const [identifier, setIdentifier] = useState('');
  const [recoveryId, setRecoveryId] = useState('');
  const [code, setCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setError('');
    try { await action(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.'); }
    finally { setBusy(false); }
  }

  const start = () => run(async () => {
    if (identifier.trim().length < 3) throw new Error('Enter your account email or phone number.');
    const result = await startPasswordRecovery(identifier);
    setRecoveryId(result.recoveryId);
    setStep('CODE');
  });

  const verify = () => run(async () => {
    if (!/^\d{6}$/.test(code.trim())) throw new Error('Enter the 6-digit security code.');
    const result = await verifyPasswordRecovery(recoveryId, code);
    setResetToken(result.resetToken);
    setStep('PASSWORD');
  });

  const reset = () => run(async () => {
    if (password.length < 15) throw new Error('Password must be at least 15 characters.');
    if (password.length > 128) throw new Error('Password cannot exceed 128 characters.');
    if (password !== confirmPassword) throw new Error('Passwords do not match.');
    await resetPassword(resetToken, password);
    setStep('DONE');
  });

  return (
    <View style={styles.page}>
      <View style={styles.card}>
        <Text style={styles.title}>{step === 'DONE' ? 'Password reset' : 'Reset your password'}</Text>
        <Text style={styles.copy}>
          {step === 'IDENTIFIER' && 'Enter the email or phone number registered with CareTake. We will send a 6-digit security code by SMS to the verified phone on the account.'}
          {step === 'CODE' && 'Enter the 6-digit security code. It expires in 10 minutes.'}
          {step === 'PASSWORD' && 'Create a new password. Resetting it will sign out existing sessions.'}
          {step === 'DONE' && 'Your password has been reset. Sign in with your new password.'}
        </Text>

        {step === 'IDENTIFIER' && <TextInput style={styles.input} value={identifier} onChangeText={setIdentifier} autoCapitalize="none" placeholder="Email or phone number" placeholderTextColor={theme.colors.textSecondary} editable={!busy} />}
        {step === 'CODE' && <TextInput style={styles.input} value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} placeholder="6-digit code" placeholderTextColor={theme.colors.textSecondary} editable={!busy} />}
        {step === 'PASSWORD' && <>
          <TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry placeholder="New password" placeholderTextColor={theme.colors.textSecondary} editable={!busy} />
          <TextInput style={styles.input} value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry placeholder="Confirm new password" placeholderTextColor={theme.colors.textSecondary} editable={!busy} />
        </>}

        {!!error && <Text style={styles.error}>{error}</Text>}

        {step !== 'DONE' ? (
          <Pressable style={[styles.button,busy&&styles.disabled]} disabled={busy} onPress={step==='IDENTIFIER'?start:step==='CODE'?verify:reset}>
            {busy ? <ActivityIndicator color={theme.colors.textInverse} /> : <Text style={styles.buttonText}>{step==='IDENTIFIER'?'Send code':step==='CODE'?'Verify code':'Reset password'}</Text>}
          </Pressable>
        ) : (
          <Pressable style={styles.button} onPress={() => router.replace('/(auth)/login')}>
            <Text style={styles.buttonText}>Back to sign in</Text>
          </Pressable>
        )}
        {step !== 'DONE' && <Pressable onPress={() => router.replace('/(auth)/login')} disabled={busy}><Text style={styles.link}>Back to sign in</Text></Pressable>}
      </View>
    </View>
  );
}

function createStyles(theme: ReturnType<typeof useCaretakeTheme>) { return StyleSheet.create({
  page:{flex:1,justifyContent:'center',padding:24,backgroundColor:theme.colors.background},
  card:{gap:16,backgroundColor:theme.colors.surface,borderWidth:1,borderColor:theme.colors.border,borderRadius:theme.radius.lg,padding:20},
  title:{...theme.typography.pageTitle,color:theme.colors.text},
  copy:{...theme.typography.body,color:theme.colors.textSecondary},
  input:{...theme.typography.body,borderWidth:1,borderColor:theme.colors.border,borderRadius:12,paddingHorizontal:14,paddingVertical:13,backgroundColor:theme.colors.background,color:theme.colors.text},
  button:{minHeight:50,borderRadius:12,alignItems:'center',justifyContent:'center',backgroundColor:theme.colors.primary},
  disabled:{opacity:.6},
  buttonText:{...theme.typography.button,color:theme.colors.textInverse},
  error:{...theme.typography.caption,color:theme.colors.danger},
  link:{...theme.typography.label,textAlign:'center',padding:8,color:theme.colors.primaryDark},
}); }