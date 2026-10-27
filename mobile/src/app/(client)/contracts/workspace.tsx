import {
  router,
  useFocusEffect,
} from 'expo-router';
import {
  useCallback,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  listClientContracts,
  type ClientContractSummary,
} from '@/lib/contracts-api';
import {
  getUserErrorMessage,
} from '@/lib/user-error';
import { typography as careTypography } from '@/design/typography';
import {
  ContractAmbientBackground,
} from '@/components/care/ContractAmbientBackground';
import {
  useCaretakeTheme,
} from '@/hooks/use-caretake-theme';

const PURPLE = '#7C3AED';
const PURPLE_SOFT = '#F3E8FF';

function pretty(value?: string | null) {
  if (!value) return '—';
  return value
    .toLowerCase()
    .split('_')
    .map(part =>
      part.charAt(0).toUpperCase() +
      part.slice(1),
    )
    .join(' ');
}

export default function RecurringCareWorkspaceScreen() {
  const theme = useCaretakeTheme();
  const [items,setItems] =
    useState<ClientContractSummary[]>([]);
  const [loading,setLoading] =
    useState(true);
  const [refreshing,setRefreshing] =
    useState(false);
  const [error,setError] =
    useState('');

  const load = useCallback(async (refresh=false) => {
    refresh ? setRefreshing(true) : setLoading(true);
    setError('');
    try {
      const response = await listClientContracts();
      setItems(response.data ?? []);
    } catch (cause) {
      setError(
        getUserErrorMessage(
          cause,
          'We could not load recurring care right now.',
        ),
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  },[]);

  useFocusEffect(
    useCallback(() => {
      void load();
    },[load]),
  );

  if (loading) {
    return (
      <View style={[styles.center,{backgroundColor:theme.colors.background}]}>
        <ActivityIndicator color={PURPLE} />
        <Text style={[styles.muted,{color:theme.colors.textSecondary}]}>
          Preparing recurring care workspace…
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.screen,{backgroundColor:theme.colors.background}]}>
      <ContractAmbientBackground />
      <View style={[styles.header,{borderBottomColor:theme.colors.border}]}>
        <Pressable onPress={() => router.replace('/(client)/care' as any)}>
          <Text style={[styles.back,{color:PURPLE}]}>Care</Text>
        </Pressable>
        <View style={styles.headerTitleWrap}>
          <Text style={[styles.headerTitle,{color:theme.colors.text}]}>Recurring Care Workspace</Text>
          <Text style={[styles.headerSub,{color:theme.colors.textSecondary}]}>Plan, review and manage regular care</Text>
        </View>
        <View style={{width:38}} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
          />
        }
      >
        <View style={[styles.hero,{backgroundColor:PURPLE_SOFT,borderColor:'#DDD6FE'}]}>
          <Text style={styles.eyebrow}>RECURRING CARE</Text>
          <Text style={[styles.heroTitle,{color:theme.colors.text}]}>One workspace for ongoing care</Text>
          <Text style={[styles.heroBody,{color:theme.colors.textSecondary}]}>
            Build a regular schedule step by step, review the price, submit it for CareTake approval and manage it here afterwards.
          </Text>

          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/(client)/contracts/new' as any)}
            style={styles.purpleButton}
          >
            <View>
              <Text style={styles.purpleEyebrow}>NEW ARRANGEMENT</Text>
              <Text style={styles.purpleTitle}>Start recurring care</Text>
            </View>
            <Text style={styles.arrow}>→</Text>
          </Pressable>
        </View>

        <View style={[styles.infoCard,{backgroundColor:theme.colors.surface,borderColor:theme.colors.border}]}>
          <Text style={[styles.cardTitle,{color:theme.colors.text}]}>How operational care works</Text>
          <Text style={[styles.cardBody,{color:theme.colors.textSecondary}]}>
            Your full recurring schedule stays visible in this workspace. Each care date becomes a normal Upcoming booking only when its scheduled start is within 10 hours.
          </Text>
        </View>

        {error ? (
          <Pressable
            onPress={() => void load()}
            style={[styles.errorCard,{borderColor:theme.colors.border}]}
          >
            <Text style={styles.errorText}>{error}</Text>
            <Text style={styles.retry}>Try again</Text>
          </Pressable>
        ) : null}

        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle,{color:theme.colors.text}]}>Your recurring care</Text>
          <Pressable onPress={() => router.push('/(client)/contracts' as any)}>
            <Text style={styles.link}>View all</Text>
          </Pressable>
        </View>

        {items.length === 0 ? (
          <View style={[styles.empty,{backgroundColor:theme.colors.surface,borderColor:theme.colors.border}]}>
            <Text style={[styles.cardTitle,{color:theme.colors.text}]}>No recurring care yet</Text>
            <Text style={[styles.cardBody,{color:theme.colors.textSecondary}]}>Start your first regular-care arrangement from this workspace.</Text>
          </View>
        ) : (
          items.slice(0,4).map(contract => (
            <Pressable
              key={contract.id}
              onPress={() => router.push(`/(client)/contracts/${contract.id}` as any)}
              style={[styles.contractCard,{backgroundColor:theme.colors.surface,borderColor:theme.colors.border}]}
            >
              <View style={styles.contractTop}>
                <View style={{flex:1}}>
                  <Text style={[styles.contractTitle,{color:theme.colors.text}]}>{pretty(contract.serviceType)}</Text>
                  <Text style={[styles.muted,{color:theme.colors.textSecondary}]}>{contract.recipientName}</Text>
                </View>
                <Text style={styles.status}>{pretty(contract.status)}</Text>
              </View>
              <Text style={[styles.muted,{color:theme.colors.textSecondary}]}>Open contract →</Text>
            </Pressable>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles=StyleSheet.create({
  screen:{flex:1},
  center:{flex:1,alignItems:'center',justifyContent:'center',gap:10},
  header:{minHeight:76,paddingHorizontal:18,borderBottomWidth:StyleSheet.hairlineWidth,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  back:{...careTypography.bodyMedium},
  headerTitleWrap:{alignItems:'center',flex:1},
  headerTitle:{fontSize:18,fontWeight: '600',},
  headerSub:{fontSize:12,marginTop:2},
  content:{padding:18,paddingBottom:120,gap:14},
  hero:{padding:18,borderRadius:22,borderWidth:1},
  eyebrow:{...careTypography.status,letterSpacing:1,color:PURPLE},
  heroTitle:{...careTypography.pageTitle,marginTop:8},
  heroBody:{fontSize:15,lineHeight:22,marginTop:8},
  purpleButton:{minHeight:76,borderRadius:18,backgroundColor:PURPLE,marginTop:18,paddingHorizontal:18,paddingVertical:14,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  purpleEyebrow:{...careTypography.label,letterSpacing:.8,color:'#DDD6FE'},
  purpleTitle:{...careTypography.sectionTitle,color:'#FFF',marginTop:2},
  arrow:{fontSize:28,fontWeight:'700',color:'#FFF'},
  infoCard:{padding:16,borderRadius:18,borderWidth:1},
  cardTitle:{...careTypography.headline},
  cardBody:{...careTypography.secondary,marginTop:6},
  errorCard:{padding:14,borderRadius:16,borderWidth:1,backgroundColor:'#FEF2F2'},
  errorText:{color:'#B42318',fontWeight:'700'},
  retry:{color:PURPLE,fontWeight: '600',marginTop:6},
  sectionHeader:{marginTop:6,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  sectionTitle:{...careTypography.sectionTitle},
  link:{color:PURPLE,fontWeight: '600',},
  empty:{padding:18,borderRadius:18,borderWidth:1},
  contractCard:{padding:16,borderRadius:18,borderWidth:1,gap:8},
  contractTop:{flexDirection:'row',gap:12,alignItems:'flex-start'},
  contractTitle:{...careTypography.headline},
  muted:{...careTypography.caption},
  status:{...careTypography.status,color:PURPLE},
});
