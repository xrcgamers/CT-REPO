import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '@/context/auth-context';
import { mobileTheme as theme } from '@/design';
import { listNotifications } from '@/lib/notifications-api';
import { AvailabilityCard } from '@/features/caretaker/components/AvailabilityCard';
import { LocationReadinessCard } from '@/features/caretaker/components/LocationReadinessCard';
import { listCaretakerAssignments, listCaretakerOffers, type CaretakerAssignment, type CaretakerAssignmentOffer } from '@/lib/caretaker-api';

const LIVE = new Set(['CT_EN_ROUTE','CT_ARRIVED','IN_PROGRESS','COMPLETION_REQUESTED']);
const label=(v:string)=>v.toLowerCase().split('_').map(x=>x[0].toUpperCase()+x.slice(1)).join(' ');
const when=(v:string)=>new Date(v).toLocaleString([], { weekday:'short', month:'short', day:'numeric', hour:'numeric', minute:'2-digit' });

export default function CaretakerHome(){
 const {session}=useAuth();
 const [offers,setOffers]=useState<CaretakerAssignmentOffer[]>([]);
 const [assignments,setAssignments]=useState<CaretakerAssignment[]>([]);
 const [loading,setLoading]=useState(true),[refreshing,setRefreshing]=useState(false);
 const [error,setError]=useState<string|null>(null);
 const [notificationUnread,setNotificationUnread]=useState(0);
 const load=useCallback(async(refresh=false)=>{
  if(!session?.accessToken)return;
  refresh?setRefreshing(true):setLoading(true); setError(null);
  try{
   const [o,a]=await Promise.all([listCaretakerOffers(session.accessToken),listCaretakerAssignments(session.accessToken)]);
   const now=Date.now();
   setOffers(o.data.filter(x=>x.status!=='DECLINED'&&x.status!=='EXPIRED'&&new Date(x.expiresAt).getTime()>now));
   setAssignments(a.data);
  }catch{setError('We could not refresh your care information.')}
  finally{setLoading(false);setRefreshing(false);}
 },[session?.accessToken]);
 useEffect(()=>{void load();},[load]);
 useEffect(()=>{
  if(!session?.accessToken)return;
  let cancelled=false;
  void listNotifications(session.accessToken)
   .then(r=>{if(!cancelled)setNotificationUnread(r.unread??0)})
   .catch(()=>{});
  return()=>{cancelled=true};
 },[session?.accessToken]);
 const active=useMemo(()=>assignments.find(x=>x.status==='ACTIVE'&&x.booking.session&&LIVE.has(x.booking.session.status))??null,[assignments]);
 const next=useMemo(()=>assignments.filter(x=>x.status==='ACTIVE'&&!['COMPLETED','COMPLETED_AUTO','CANCELLED'].includes(x.booking.session?.status??'')&&new Date(x.scheduledEndAt).getTime()>=Date.now()).sort((a,b)=>+new Date(a.scheduledStartAt)-+new Date(b.scheduledStartAt)).find(x=>x.id!==active?.id)??null,[assignments,active?.id]);
 return <ScrollView style={styles.screen} contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={()=>void load(true)} tintColor={theme.colors.primary}/>}>
  <View style={styles.homeHeaderRow}>
   <View style={styles.homeHeaderCopy}>
    <Text style={styles.eyebrow}>CARETAKER HOME</Text>
    <Text style={styles.heading}>Ready to care?</Text>
   </View>
   <Pressable
    accessibilityRole="button"
    accessibilityLabel={notificationUnread?`Notifications, ${notificationUnread} unread`:'Notifications'}
    onPress={()=>router.push('/notifications' as any)}
    style={styles.notificationBell}
   >
    <Text style={styles.notificationBellText}>🔔</Text>
    {notificationUnread>0?<View style={styles.notificationBadge}><Text style={styles.notificationBadgeText}>{notificationUnread>99?'99+':notificationUnread}</Text></View>:null}
   </Pressable>
  </View>
  <Text style={styles.intro}>Manage your availability and see what needs your attention next.</Text>
  <AvailabilityCard/><LocationReadinessCard/>
  <Text style={styles.section}>Current care</Text>
  {loading?<Card><ActivityIndicator color={theme.colors.primary}/><Text style={styles.body}>Checking your care requests…</Text></Card>
  :error?<Card><Text style={styles.title}>Couldn’t refresh Home</Text><Text style={styles.body}>{error}</Text><Action text="Try again" onPress={()=>void load()}/></Card>
  :active?<Card><Text style={styles.pill}>ACTIVE CARE</Text><Text style={styles.title}>{label(active.booking.serviceType)}</Text><Text style={styles.body}>{when(active.scheduledStartAt)}</Text><Text style={styles.meta}>{active.booking.serviceLocation.addressText}</Text><Action text="Continue care" primary onPress={()=>router.push({pathname:'/(caretaker)/active',params:{assignmentId:active.id}} as any)}/></Card>
  :offers.length?<Card><Text style={styles.pill}>NEW REQUEST</Text><Text style={styles.title}>{offers.length===1?label(offers[0].booking.serviceType):offers.length+' care requests waiting'}</Text><Text style={styles.body}>Review the request details before accepting or declining.</Text><Action text="View request" primary onPress={()=>router.push('/(caretaker)/caretake')}/></Card>
  :<Card><Text style={styles.title}>You’re ready for care requests</Text><Text style={styles.body}>New nearby requests will appear here when they are offered to you.</Text><Action text="Open Care" onPress={()=>router.push('/(caretaker)/caretake')}/></Card>}
  <View style={styles.row}><Text style={styles.section}>Up next</Text><Pressable onPress={()=>router.push('/(caretaker)/schedule')}><Text style={styles.link}>Activity</Text></Pressable></View>
  {next?<Pressable style={styles.card} onPress={()=>router.push('/(caretaker)/schedule')}><Text style={styles.title}>{label(next.booking.serviceType)}</Text><Text style={styles.body}>{when(next.scheduledStartAt)}</Text><Text style={styles.meta}>{next.booking.serviceLocation.addressText}</Text></Pressable>:<Card><Text style={styles.title}>Nothing scheduled next</Text><Text style={styles.body}>Your next confirmed care assignment will appear here.</Text></Card>}
  <View style={{height:110}}/>
 </ScrollView>;
}
function Card({children}:{children:React.ReactNode}){return <View style={styles.card}>{children}</View>}
function Action({text,onPress,primary=false}:{text:string;onPress:()=>void;primary?:boolean}){return <Pressable style={[styles.button,primary&&styles.primary]} onPress={onPress}><Text style={[styles.buttonText,primary&&styles.primaryText]}>{text}</Text></Pressable>}
const styles=StyleSheet.create({
 screen:{flex:1,backgroundColor:theme.colors.background},content:{paddingHorizontal:18,paddingTop:24},
 homeHeaderRow:{flexDirection:'row',alignItems:'flex-start',justifyContent:'space-between',gap:12},homeHeaderCopy:{flex:1},
 notificationBell:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:22,backgroundColor:theme.colors.surface,borderWidth:1,borderColor:theme.colors.border,position:'relative'},
 notificationBellText:{fontSize:20},
 notificationBadge:{position:'absolute',top:-4,right:-4,minWidth:20,height:20,paddingHorizontal:5,borderRadius:10,alignItems:'center',justifyContent:'center',backgroundColor:theme.colors.danger},
 notificationBadgeText:{...theme.typography.caption,color:theme.colors.textInverse},
 eyebrow:{...theme.typography.label,color:theme.colors.primary},heading:{...theme.typography.display,color:theme.colors.text,marginTop:6},
 intro:{...theme.typography.body,color:theme.colors.textSecondary,marginTop:6},section:{...theme.typography.headline,color:theme.colors.text,marginTop:26,marginBottom:10},
 row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},link:{...theme.typography.button,color:theme.colors.primary,marginTop:18},
 card:{padding:18,borderRadius:theme.radius.lg,backgroundColor:theme.colors.surface,borderWidth:1,borderColor:theme.colors.border,gap:6},
 pill:{...theme.typography.label,color:theme.colors.primary},title:{...theme.typography.headline,color:theme.colors.text},
 body:{...theme.typography.body,color:theme.colors.textSecondary},meta:{...theme.typography.caption,color:theme.colors.textTertiary},
 button:{alignSelf:'flex-start',marginTop:10,paddingHorizontal:15,paddingVertical:11,borderRadius:theme.radius.md,backgroundColor:theme.colors.primarySoft},
 primary:{backgroundColor:theme.colors.primary},buttonText:{...theme.typography.button,color:theme.colors.primary},primaryText:{color:theme.colors.textInverse}
});