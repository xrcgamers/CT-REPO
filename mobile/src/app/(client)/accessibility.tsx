import { router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { ScreenHeader } from '@/features/client/components/ScreenHeader';
import { useAccessibility } from '@/context/accessibility-context';
import { useCaretakeTheme } from '@/hooks/use-caretake-theme';
import type { ContrastPreference, TextSizePreference } from '@/lib/accessibility-preferences';

const TEXT_STEPS: Array<{ value: TextSizePreference; label: string }> = [
  { value: 'SMALLEST', label: 'Smallest' },
  { value: 'SMALLER', label: 'Smaller' },
  { value: 'SMALL', label: 'Small' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'BIG', label: 'Big' },
  { value: 'BIGGER', label: 'Bigger' },
  { value: 'BIGGEST', label: 'Biggest' },
];

const CONTRAST_STEPS: Array<{ value: ContrastPreference; label: string }> = [
  { value: 'STANDARD', label: 'Standard' },
  { value: 'ENHANCED', label: 'Enhanced' },
  { value: 'HIGH', label: 'High' },
];

export default function AccessibilityScreen() {
  const { preferences: prefs, ready, setPreference } = useAccessibility();
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);

  if (!ready) {
    return <View style={styles.loading}><ActivityIndicator color={theme.colors.primary} /></View>;
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <ScreenHeader title="Accessibility" subtitle="Adjust CareTake to make important care information easier to use."  backTo="/(client)/account" />

      <Text style={styles.section}>Appearance</Text>
      <View style={styles.segmentRow}>
        {(['LIGHT','DARK'] as const).map(value => (
          <Choice key={value} label={value === 'LIGHT' ? 'Light' : 'Dark'} selected={prefs.appearance === value}
            onPress={() => void setPreference('appearance', value)} styles={styles} />
        ))}
      </View>

      <Text style={styles.section}>Text size</Text>
      <Text style={styles.detail}>Choose the size that is most comfortable on this display.</Text>
      <View style={styles.scaleLine}>
        {TEXT_STEPS.map(step => (
          <Pressable key={step.value} accessibilityRole="button"
            accessibilityState={{ selected: prefs.textSize === step.value }}
            accessibilityLabel={step.label + ' text'}
            onPress={() => void setPreference('textSize', step.value)}
            style={styles.scaleStep}>
            <View style={[styles.scaleDot, prefs.textSize === step.value && styles.scaleDotActive]} />
            <Text style={[styles.scaleLabel, prefs.textSize === step.value && styles.scaleLabelActive]}>{step.label}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.preview}><Text style={styles.previewText}>Care details should remain clear and comfortable to read.</Text></View>

      <Text style={styles.section}>Contrast</Text>
      <Text style={styles.detail}>Increase separation between text, cards and controls.</Text>
      <View style={styles.segmentRow}>
        {CONTRAST_STEPS.map(step => (
          <Choice key={step.value} label={step.label} selected={prefs.contrast === step.value}
            onPress={() => void setPreference('contrast', step.value)} styles={styles} />
        ))}
      </View>
      <View style={styles.contrastPreview}>
        <View style={styles.sampleCard}><Text style={styles.title}>Care information</Text><Text style={styles.detail}>A visual preview of the selected contrast.</Text></View>
      </View>

      <Text style={styles.section}>Motion & assistance</Text>
      <Toggle title="Reduce motion" detail="Reduce decorative movement and pulsing where supported."
        value={prefs.reduceMotion} onChange={value => void setPreference('reduceMotion', value)} styles={styles} />
      <Toggle title="Extra screen-reader hints" detail="Provide additional spoken guidance for important actions. Off by default."
        value={prefs.screenReaderHints} onChange={value => void setPreference('screenReaderHints', value)} styles={styles} />

      <View style={styles.note}><Text style={styles.noteTitle}>Accessibility preferences</Text><Text style={styles.detail}>These preferences are stored on this device. CareTake does not require you to disclose a disability to use accessibility features.</Text></View>
    </ScrollView>
  );
}

function Choice({ label, selected, onPress, styles }: { label: string; selected: boolean; onPress(): void; styles: ReturnType<typeof createStyles> }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress}
    style={[styles.choice, selected && styles.choiceActive]}><Text style={[styles.choiceText, selected && styles.choiceTextActive]}>{label}</Text></Pressable>;
}

function Toggle({ title, detail, value, onChange, styles }: { title: string; detail: string; value: boolean; onChange(v:boolean):void; styles: ReturnType<typeof createStyles> }) {
  return <View style={styles.row}><View style={{flex:1}}><Text style={styles.title}>{title}</Text><Text style={styles.detail}>{detail}</Text></View><Switch value={value} onValueChange={onChange}/></View>;
}

function createStyles(theme: ReturnType<typeof useCaretakeTheme>) {
  return StyleSheet.create({
    loading:{flex:1,alignItems:'center',justifyContent:'center',backgroundColor:theme.colors.background},
    screen:{flex:1,backgroundColor:theme.colors.background},
    content:{paddingBottom:80},
    section:{...theme.typography.headline,marginHorizontal:20,marginTop:18,marginBottom:8,color:theme.colors.text},
    detail:{...theme.typography.caption,color:theme.colors.textSecondary,marginTop:4},
    row:{marginHorizontal:20,marginBottom:10,padding:16,borderRadius:theme.radius.md,backgroundColor:theme.colors.surface,borderWidth:1,borderColor:theme.colors.border,flexDirection:'row',alignItems:'center',gap:12},
    title:{...theme.typography.bodyMedium,color:theme.colors.text},
    note:{margin:20,padding:16,borderRadius:theme.radius.md,backgroundColor:theme.colors.primarySoft},
    noteTitle:{...theme.typography.headline,color:theme.colors.primaryDark},
    segmentRow:{flexDirection:'row',gap:8,marginHorizontal:20,marginBottom:10},
    choice:{flex:1,minHeight:46,borderRadius:theme.radius.md,borderWidth:1,borderColor:theme.colors.border,backgroundColor:theme.colors.surface,alignItems:'center',justifyContent:'center',paddingHorizontal:8},
    choiceActive:{borderColor:theme.colors.primary,backgroundColor:theme.colors.primarySoft},
    choiceText:{...theme.typography.label,color:theme.colors.textSecondary},
    choiceTextActive:{color:theme.colors.primaryDark},
    scaleLine:{flexDirection:'row',alignItems:'flex-start',marginHorizontal:12,marginTop:12,marginBottom:14},
    scaleStep:{flex:1,alignItems:'center',minHeight:64},
    scaleDot:{width:12,height:12,borderRadius:6,backgroundColor:theme.colors.border,marginBottom:7},
    scaleDotActive:{width:18,height:18,borderRadius:9,backgroundColor:theme.colors.primary,marginTop:-3,marginBottom:4},
    scaleLabel:{...theme.typography.status,color:theme.colors.textSecondary,textAlign:'center',fontSize:9},
    scaleLabelActive:{color:theme.colors.primaryDark,fontWeight:'700'},
    preview:{marginHorizontal:20,padding:16,borderRadius:theme.radius.md,backgroundColor:theme.colors.surface,borderWidth:1,borderColor:theme.colors.border},
    previewText:{...theme.typography.body,color:theme.colors.text},
    contrastPreview:{marginHorizontal:20,marginTop:2,marginBottom:6},
    sampleCard:{padding:14,borderRadius:theme.radius.md,backgroundColor:theme.colors.surface,borderWidth:2,borderColor:theme.colors.border},
  });
}
