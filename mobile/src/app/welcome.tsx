import { Redirect, router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CaretakeLogo } from '@/components/caretake-logo';
import { useAccessibility } from '@/context/accessibility-context';
import { useAuth } from '@/context/auth-context';
import { useCaretakeTheme } from '@/hooks/use-caretake-theme';

export default function WelcomeScreen() {
  const { ready, session } = useAuth();
  const { ready: accessibilityReady, preferences, setPreference } = useAccessibility();
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);

  if (!ready || !accessibilityReady) return null;
  if (session?.user.role === 'CLIENT') return <Redirect href="/(client)/home" />;
  if (session?.user.role === 'CARETAKER') return <Redirect href="/(caretaker)/caretake" />;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.screen}>
        <View style={styles.appearanceBar}>
          <Text style={styles.appearanceLabel}>Appearance</Text>
          <View style={styles.appearanceChoices}>
            {(['LIGHT','DARK'] as const).map(value => {
              const selected = preferences.appearance === value;
              return (
                <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected }}
                  accessibilityLabel={(value === 'LIGHT' ? 'Light' : 'Dark') + ' mode'}
                  onPress={() => void setPreference('appearance', value)}
                  style={[styles.modeButton, selected && styles.modeButtonActive]}>
                  <Text style={[styles.modeText, selected && styles.modeTextActive]}>{value === 'LIGHT' ? 'Light' : 'Dark'}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.hero}>
          <CaretakeLogo size={82} />
          <Text style={styles.title}>Care begins with trust.</Text>
          <Text style={styles.subtitle}>Book trusted care, follow it live, and stay connected with CareTake.</Text>
        </View>

        <View style={styles.actions}>
          <Pressable accessibilityRole="button" accessibilityLabel="Create Client account" style={styles.primary}
            onPress={() => router.push('/(auth)/register')}>
            <Text style={styles.primaryText}>Create Client account</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Sign in" style={styles.secondary}
            onPress={() => router.push('/(auth)/login')}>
            <Text style={styles.secondaryText}>Sign in</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

function createStyles(theme: ReturnType<typeof useCaretakeTheme>) {
  return StyleSheet.create({
    safe:{flex:1,backgroundColor:theme.colors.background},
    screen:{flex:1,padding:theme.spacing.xl,justifyContent:'space-between'},
    appearanceBar:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12},
    appearanceLabel:{...theme.typography.label,color:theme.colors.textSecondary},
    appearanceChoices:{flexDirection:'row',gap:6},
    modeButton:{minWidth:62,minHeight:38,borderRadius:theme.radius.pill,borderWidth:1,borderColor:theme.colors.border,alignItems:'center',justifyContent:'center',backgroundColor:theme.colors.surface},
    modeButtonActive:{borderColor:theme.colors.primary,backgroundColor:theme.colors.primarySoft},
    modeText:{...theme.typography.label,color:theme.colors.textSecondary},
    modeTextActive:{color:theme.colors.primaryDark},
    hero:{flex:1,alignItems:'center',justifyContent:'center'},
    title:{...theme.typography.pageTitle,marginTop:theme.spacing.xl,color:theme.colors.text,textAlign:'center'},
    subtitle:{...theme.typography.secondary,marginTop:theme.spacing.sm,maxWidth:380,color:theme.colors.textSecondary,textAlign:'center'},
    actions:{gap:theme.spacing.sm,paddingBottom:theme.spacing.lg},
    primary:{minHeight:theme.touch.comfortable,borderRadius:theme.radius.md,backgroundColor:theme.colors.primary,alignItems:'center',justifyContent:'center'},
    primaryText:{...theme.typography.button,color:theme.colors.textInverse},
    secondary:{minHeight:theme.touch.comfortable,borderRadius:theme.radius.md,borderWidth:1,borderColor:theme.colors.primary,alignItems:'center',justifyContent:'center'},
    secondaryText:{...theme.typography.button,color:theme.colors.primaryDark},
  });
}
