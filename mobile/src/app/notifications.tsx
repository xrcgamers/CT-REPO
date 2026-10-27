import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { safeBack } from '@/lib/navigation';

import { useAuth } from '@/context/auth-context';
import { ApiError } from '@/lib/api';
import { useCaretakeTheme } from '@/hooks/use-caretake-theme';
import { AppNotification, listNotifications, markAllNotificationsRead, markNotificationRead } from '@/lib/notifications-api';
import { getUserErrorMessage } from '@/lib/user-error';

export default function NotificationsScreen() {
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  const { session, refreshSession } = useAuth();
  const [items,setItems]=useState<AppNotification[]>([]);
  const [unread,setUnread]=useState(0);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [selected,setSelected]=useState<AppNotification | null>(null);

  const load=useCallback(async()=>{
    if(!session?.accessToken) return;
    setError('');
    try {
      let accessToken=session.accessToken;
      let response;
      try {
        response=await listNotifications(accessToken);
      } catch(e:unknown) {
        if (!(e instanceof ApiError) || e.status !== 401) throw e;
        const refreshed=await refreshSession();
        if (!refreshed?.accessToken) throw e;
        accessToken=refreshed.accessToken;
        response=await listNotifications(accessToken);
      }
      setItems(response.notifications ?? []);
      setUnread(response.unread ?? 0);
    } catch(e:unknown) {
      setError(getUserErrorMessage(e,'We could not load your notifications.'));
    } finally { setLoading(false); }
  },[session?.accessToken, refreshSession]);

  useEffect(()=>{ void load(); },[load]);

  async function selectNotification(item: AppNotification) {
    if(!session?.accessToken) return;
    if(!item.readAt) {
      try {
        await markNotificationRead(session.accessToken,item.id);
        const readAt=new Date().toISOString();
        item={...item,readAt};
        setItems(current=>current.map(n=>n.id===item.id?item:n));
        setUnread(n=>Math.max(0,n-1));
      } catch {}
    }
    setSelected(item);
  }

  function openRelated(
    item: AppNotification,
  ) {
    const ref =
      (
        item.referenceType ??
        ''
      ).toUpperCase();

    const referenceId =
      item.referenceId;

    const data =
      item.data &&
      typeof item.data ===
        'object'
        ? (
            item.data as Record<
              string,
              unknown
            >
          )
        : {};

    const contractId =
      typeof data.contractId ===
        'string'
        ? data.contractId
        : '';

    const contractSessionId =
      typeof data.contractSessionId ===
        'string'
        ? data.contractSessionId
        : referenceId ?? '';

    /*
     * Contract-session notifications must route to the
     * occurrence itself, not generic Activity / Active Care.
     */
    if (
      ref ===
        'CONTRACT_SESSION' &&
      contractId &&
      contractSessionId
    ) {
      if (
        session?.user.role ===
        'CLIENT'
      ) {
        return router.replace({
          pathname:
            '/(client)/contracts/[contractId]/sessions/[sessionId]',

          params: {
            contractId,
            sessionId:
              contractSessionId,
          },
        } as any);
      }

      if (
        session?.user.role ===
        'CARETAKER'
      ) {
        return router.replace({
          pathname:
            '/(caretaker)/care-contracts/[contractId]/sessions/[sessionId]',

          params: {
            contractId,
            sessionId:
              contractSessionId,
          },
        } as any);
      }
    }

    /*
     * Existing non-contract notification routing.
     */
    const lowerRef =
      ref.toLowerCase();

    if (
      session?.user.role ===
      'CLIENT'
    ) {
      if (
        referenceId &&
        lowerRef.includes(
          'booking',
        )
      ) {
        return router.replace(
          `/(client)/booking/${referenceId}` as any,
        );
      }

      if (
        lowerRef.includes(
          'care',
        ) &&
        lowerRef.includes(
          'circle',
        )
      ) {
        return router.replace(
          '/(client)/care-circle' as any,
        );
      }

      return router.replace(
        '/(client)/activity' as any,
      );
    }

    if (
      session?.user.role ===
      'CARETAKER'
    ) {
      if (
        referenceId &&
        lowerRef.includes(
          'assignment',
        )
      ) {
        return router.replace({
          pathname:
            '/(caretaker)/active',

          params: {
            assignmentId:
              referenceId,
          },
        } as any);
      }

      return router.replace(
        '/(caretaker)/caretake' as any,
      );
    }
  }

  async function readAll() {
    if(!session?.accessToken || unread===0) return;
    try {
      await markAllNotificationsRead(session.accessToken);
      const now=new Date().toISOString();
      setItems(current=>current.map(n=>({...n,readAt:n.readAt ?? now})));
      setUnread(0);
    } catch(e:unknown) { setError(getUserErrorMessage(e,'We could not mark notifications as read.')); }
  }

  return (
    <View style={styles.overlay}>
      <View style={styles.panel}>
        <View style={styles.handle}/>
        {selected ? (
          <>
            <View style={styles.header}>
              <View style={styles.headerCopy}>
                <Text style={styles.eyebrow}>NOTIFICATION</Text>
                <Text style={styles.title}>{selected.title}</Text>
              </View>
              <Pressable accessibilityRole="button" onPress={()=>setSelected(null)} style={styles.back}>
                <Text style={styles.backText}>Back</Text>
              </Pressable>
            </View>
            <ScrollView style={styles.scroll} contentContainerStyle={styles.detailContent}>
              <View style={styles.detailCard}>
                {selected.actionRequired ? (
                  <View
                    style={
                      styles.actionBanner
                    }
                  >
                    <View
                      style={
                        styles.actionDot
                      }
                    />

                    <View
                      style={
                        styles.actionBannerCopy
                      }
                    >
                      <Text
                        style={
                          styles.actionBannerTitle
                        }
                      >
                        Action required
                      </Text>

                      <Text
                        style={
                          styles.actionBannerText
                        }
                      >
                        Needs your response
                      </Text>
                    </View>
                  </View>
                ) : null}

                <Text style={styles.body}>{selected.body}</Text>
                <Text style={styles.time}>{new Date(selected.createdAt).toLocaleString()}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  openRelated(
                    selected,
                  )
                }
                style={
                  styles.primary
                }
              >
                <Text
                  style={
                    styles.primaryText
                  }
                >
                  {selected.actionRequired
                    ? 'Review and respond'
                    : 'View related care'}
                </Text>
              </Pressable>
            </ScrollView>
          </>
        ) : (
          <>
            <View style={styles.header}>
              <View style={styles.headerCopy}>
                <Text style={styles.title}>Notifications</Text>
                <Text style={styles.subtitle}>{unread ? `${unread} unread` : 'You are up to date'}</Text>
              </View>
              <Pressable accessibilityRole="button" onPress={()=>safeBack('/welcome')} style={styles.back}>
                <Text style={styles.backText}>Close</Text>
              </Pressable>
            </View>
            <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
              {unread>0?<Pressable accessibilityRole="button" onPress={()=>void readAll()} style={styles.readAll}><Text style={styles.readAllText}>Mark all as read</Text></Pressable>:null}
              {loading?<ActivityIndicator color={theme.colors.primary} style={styles.loader}/>:null}
              {error?<Text style={styles.error}>{error}</Text>:null}
              {!loading && items.length===0?<View style={styles.empty}><Text style={styles.emptyTitle}>No notifications yet</Text><Text style={styles.emptyText}>Important care updates will appear here.</Text></View>:null}
              <View
                style={
                  styles.list
                }
              >
                {items.map(
                  item => (
                    <Pressable
                      accessibilityRole="button"
                      key={
                        item.id
                      }
                      onPress={() =>
                        void selectNotification(
                          item,
                        )
                      }
                      style={[
                        styles.card,

                        !item.readAt &&
                          styles.unread,

                        item.actionRequired &&
                          styles.actionRequiredCard,
                      ]}
                    >
                      <View
                        style={
                          styles.cardTop
                        }
                      >
                        <Text
                          style={
                            styles.cardTitle
                          }
                        >
                          {
                            item.title
                          }
                        </Text>

                        {!item.readAt ? (
                          <View
                            style={
                              styles.dot
                            }
                          />
                        ) : null}
                      </View>

                      {item.actionRequired ? (
                        <View
                          style={
                            styles.actionBadge
                          }
                        >
                          <Text
                            style={
                              styles.actionBadgeText
                            }
                          >
                            ACTION REQUIRED
                          </Text>
                        </View>
                      ) : null}

                      <Text
                        style={
                          styles.body
                        }
                        numberOfLines={
                          3
                        }
                      >
                        {
                          item.body
                        }
                      </Text>

                      <Text
                        style={
                          styles.time
                        }
                      >
                        {new Date(
                          item.createdAt,
                        ).toLocaleString()}
                      </Text>
                    </Pressable>
                  ),
                )}
              </View>
            </ScrollView>
          </>
        )}
      </View>
    </View>
  );
}

function createStyles(theme: ReturnType<typeof useCaretakeTheme>) { return StyleSheet.create({
  overlay:{flex:1,justifyContent:'center',paddingHorizontal:14,paddingVertical:28,backgroundColor:'rgba(0,0,0,0.28)'},
  panel:{flex:1,maxHeight:'92%',borderRadius:theme.radius.xl,backgroundColor:theme.colors.surface,borderWidth:1,borderColor:theme.colors.border,overflow:'hidden',...theme.shadow.floating},
  handle:{alignSelf:'center',width:44,height:5,borderRadius:theme.radius.pill,backgroundColor:theme.colors.border,marginTop:10,marginBottom:2},
  scroll:{flex:1},
  content:{padding:18,paddingTop:8,paddingBottom:32},
  detailContent:{padding:18,paddingTop:8,paddingBottom:32,gap:14},
  header:{flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:18,paddingTop:12,paddingBottom:14},
  headerCopy:{flex:1},
  eyebrow:{...theme.typography.label,color:theme.colors.primary,marginBottom:4},
  title:{...theme.typography.pageTitle,color:theme.colors.text},
  subtitle:{...theme.typography.secondary,color:theme.colors.textSecondary,marginTop:3},
  back:{minHeight:40,justifyContent:'center',paddingHorizontal:12,borderRadius:theme.radius.md,borderWidth:1,borderColor:theme.colors.border,backgroundColor:theme.colors.background},
  backText:{...theme.typography.label,color:theme.colors.primary},
  readAll:{alignSelf:'flex-start',marginBottom:14},
  readAllText:{...theme.typography.label,color:theme.colors.primary},
  loader:{marginTop:30},
  error:{...theme.typography.body,color:theme.colors.danger,marginBottom:12},
  empty:{padding:18,borderRadius:theme.radius.lg,backgroundColor:theme.colors.background,borderWidth:1,borderColor:theme.colors.border},
  emptyTitle:{...theme.typography.cardTitle,color:theme.colors.text},
  emptyText:{...theme.typography.secondary,color:theme.colors.textSecondary,marginTop:4},
  list:{gap:10},
  card:{padding:15,borderRadius:theme.radius.lg,backgroundColor:theme.colors.background,borderWidth:1,borderColor:theme.colors.border},
  unread:{borderColor:theme.colors.primary,backgroundColor:theme.colors.primarySoft},

  actionRequiredCard:{
    borderColor:
      theme.colors.primary,
  },

  actionBadge:{
    alignSelf:
      'flex-start',

    marginTop:
      9,

    paddingHorizontal:
      9,

    paddingVertical:
      5,

    borderRadius:
      theme.radius.pill,

    backgroundColor:
      theme.colors.primarySoft,
  },

  actionBadgeText:{
    ...theme.typography.label,

    color:
      theme.colors.primary,
  },
  cardTop:{flexDirection:'row',alignItems:'center',gap:8},
  cardTitle:{...theme.typography.cardTitle,color:theme.colors.text,flex:1},
  dot:{width:8,height:8,borderRadius:4,backgroundColor:theme.colors.primary},
  body:{...theme.typography.body,color:theme.colors.textSecondary,marginTop:5},
  time:{...theme.typography.caption,color:theme.colors.textSecondary,marginTop:8},
  detailCard:{padding:18,borderRadius:theme.radius.lg,backgroundColor:theme.colors.background,borderWidth:1,borderColor:theme.colors.border},

  actionBanner:{
    flexDirection:
      'row',

    alignItems:
      'center',

    gap:
      10,

    marginBottom:
      14,

    padding:
      12,

    borderRadius:
      theme.radius.md,

    backgroundColor:
      theme.colors.primarySoft,
  },

  actionDot:{
    width:
      10,

    height:
      10,

    borderRadius:
      5,

    backgroundColor:
      theme.colors.primary,
  },

  actionBannerCopy:{
    flex:
      1,
  },

  actionBannerTitle:{
    ...theme.typography.label,

    color:
      theme.colors.primary,
  },

  actionBannerText:{
    ...theme.typography.caption,

    marginTop:
      2,

    color:
      theme.colors.textSecondary,
  },
  primary:{minHeight:48,borderRadius:theme.radius.md,backgroundColor:theme.colors.primary,alignItems:'center',justifyContent:'center',paddingHorizontal:16},
  primaryText:{...theme.typography.button,color:theme.colors.textInverse},
}); }
