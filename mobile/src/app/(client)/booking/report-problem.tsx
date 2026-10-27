import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { safeBack } from '@/lib/navigation';

import { useCaretakeTheme } from '@/hooks/use-caretake-theme';
import { reportSessionProblem } from '@/lib/safety-api';
import { getUserErrorMessage } from '@/lib/user-error';

export default function ReportProblemScreen() {
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  const params = useLocalSearchParams<{ sessionId?: string; bookingId?: string }>();
  const sessionId = Array.isArray(params.sessionId) ? params.sessionId[0] : params.sessionId;
  const bookingId = Array.isArray(params.bookingId) ? params.bookingId[0] : params.bookingId;
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    if (!sessionId || !bookingId || busy) return;
    if (subject.trim().length < 3) {
      setError('Enter a short title of at least 3 characters.');
      return;
    }
    if (description.trim().length < 10) {
      setError('Describe the problem in at least 10 characters so the CareTake team can review it.');
      return;
    }
    setBusy(true); setError('');
    try {
      await reportSessionProblem({
        sessionId,
        bookingId,
        subject: subject.trim(),
        description: description.trim(),
      });
      router.replace(`/(client)/booking/${bookingId}` as any);
    } catch (e: unknown) {
      setError(getUserErrorMessage(e, 'We could not submit your report. Please try again.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Pressable onPress={() => safeBack('/(client)/activity')}><Text style={styles.back}>‹ Back</Text></Pressable>
      <Text style={styles.title}>Report a Problem</Text>
      <Text style={styles.body}>
        Reporting a problem pauses automatic completion while the CareTake team reviews the session.
      </Text>
      <Text style={styles.label}>What happened?</Text>
      <TextInput value={subject} onChangeText={setSubject} maxLength={200} placeholder="Short title" placeholderTextColor={theme.colors.textSecondary} style={styles.input} />
      <Text style={styles.label}>Details</Text>
      <TextInput value={description} onChangeText={setDescription} maxLength={5000} multiline placeholder="Describe what happened and what you need help with." placeholderTextColor={theme.colors.textSecondary} style={[styles.input, styles.multiline]} />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable disabled={busy} onPress={() => void submit()} style={[styles.primary, busy && { opacity: 0.6 }]}>
        {busy ? <ActivityIndicator color={theme.colors.textInverse} /> : <Text style={styles.primaryText}>Submit Report</Text>}
      </Pressable>
    </ScrollView>
  );
}
function createStyles(theme: ReturnType<typeof useCaretakeTheme>) { return StyleSheet.create({
  screen:{flex:1,backgroundColor:theme.colors.background},
  content:{padding:20,paddingBottom:100,gap:14},
  back:{...theme.typography.button,color:theme.colors.primary},
  title:{...theme.typography.titleLarge,color:theme.colors.text},
  body:{...theme.typography.body,color:theme.colors.textSecondary},
  label:{...theme.typography.label,color:theme.colors.text},
  input:{...theme.typography.body,borderWidth:1,borderColor:theme.colors.border,borderRadius:theme.radius.md,padding:14,color:theme.colors.text,backgroundColor:theme.colors.surface},
  multiline:{minHeight:150,textAlignVertical:'top'},
  error:{...theme.typography.body,color:theme.colors.danger},
  primary:{minHeight:theme.touch.comfortable,borderRadius:theme.radius.md,backgroundColor:theme.colors.primary,alignItems:'center',justifyContent:'center'},
  primaryText:{...theme.typography.button,color:theme.colors.textInverse}
}); }
