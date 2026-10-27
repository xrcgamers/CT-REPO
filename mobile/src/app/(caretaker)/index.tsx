// CARETAKE_HOME_EARNINGS_OVERVIEW_V1
// CARETAKE_ASSIGNMENT_OFFER_NOTIFICATION_V1
// CARETAKE_CARETAKER_NAV_RESTORE_HOME_V1
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth } from '@/context/auth-context';
import { mobileTheme as theme } from '@/design';
import { AvailabilityCard } from '@/features/caretaker/components/AvailabilityCard';
import { LocationReadinessCard } from '@/features/caretaker/components/LocationReadinessCard';
import { listCaretakerAssignments, listCaretakerOffers, type CaretakerAssignment, type CaretakerAssignmentOffer } from '@/lib/caretaker-api';
import {
  getCaretakerEarnings,
  getContractCaretakerPayouts,
  getSettlementStatus,
  type CaretakerEarningsData,
  type ContractCaretakerPayout,
  type ContractCaretakerPayoutData,
} from '@/lib/finance-api';

const LIVE = new Set(['CT_EN_ROUTE','CT_ARRIVED','IN_PROGRESS','COMPLETION_REQUESTED']);
const label=(v:string)=>v.toLowerCase().split('_').map(x=>x[0].toUpperCase()+x.slice(1)).join(' ');
const when=(v:string)=>new Date(v).toLocaleString([], { weekday:'short', month:'short', day:'numeric', hour:'numeric', minute:'2-digit' });
const money=(amount:number,currency='UGX')=>`${currency} ${Math.round(amount).toLocaleString()}`;

type HomeFinance = {
  earnings: CaretakerEarningsData;
  contractPayouts: ContractCaretakerPayoutData;
  settlement: {
    currency: string;
    outstandingAmount: number;
    overdueAmount: number;
    matchingRestricted: boolean;
  };
};

function dateIsThisMonth(value?: string | null) {
 const d=value?new Date(value):null;
 if(!d||Number.isNaN(d.getTime()))return false;
 const now=new Date();
 return d.getFullYear()===now.getFullYear()&&d.getMonth()===now.getMonth();
}

function contractPayoutEarnedAmount(payout:ContractCaretakerPayout){
 const countable=new Set(['EARNED','PROCESSING','PAID','HELD','FAILED']);
 if(!countable.has(payout.status))return 0;
 const supplements=(payout.supplements??[])
  .filter(row=>countable.has(row.status))
  .reduce((sum,row)=>sum+Math.max(0,row.netPayoutAmount),0);
 return Math.max(0,payout.netPayoutAmount)+supplements;
}

export default function CaretakerHome(){
 const {session}=useAuth();
 const [offers,setOffers]=useState<CaretakerAssignmentOffer[]>([]);
 const [assignments,setAssignments]=useState<CaretakerAssignment[]>([]);
 const [loading,setLoading]=useState(true),[refreshing,setRefreshing]=useState(false);
 const [error,setError]=useState<string|null>(null);
 const [finance,setFinance]=useState<HomeFinance|null>(null);
 const [financeLoading,setFinanceLoading]=useState(true);
 const load=useCallback(async(refresh=false,silent=false)=>{
  if(!session?.accessToken)return;
  if(!silent){refresh?setRefreshing(true):setLoading(true); setError(null);}
  try{
   const [o,a]=await Promise.all([listCaretakerOffers(session.accessToken),listCaretakerAssignments(session.accessToken)]);
   const now=Date.now();
   setOffers(o.data.filter(x=>x.status!=='DECLINED'&&x.status!=='EXPIRED'&&new Date(x.expiresAt).getTime()>now));
   setAssignments(a.data);
  }catch{setError('We could not refresh your care information.')}
  finally{if(!silent){setLoading(false);setRefreshing(false);}}
 },[session?.accessToken]);
 const loadFinance=useCallback(async()=>{
  try{
   const [earningsResponse,settlementResponse,contractPayoutResponse]=await Promise.all([
    getCaretakerEarnings(),
    getSettlementStatus(),
    getContractCaretakerPayouts(),
   ]);
   setFinance({
    earnings:earningsResponse.data,
    settlement:settlementResponse.data,
    contractPayouts:contractPayoutResponse.data,
   });
  }catch{
   // Financial data is supplementary on Home. The full Earnings screen
   // remains the authoritative place to retry and inspect details.
  }finally{
   setFinanceLoading(false);
  }
 },[]);

 useEffect(()=>{void load();},[load]);

 useFocusEffect(
  useCallback(()=>{
   setFinanceLoading(true);
   void loadFinance();
  },[loadFinance]),
 );

 useEffect(()=>{
  if(!session?.accessToken)return;
  const timer=setInterval(()=>{void load(false,true);},5000);
  return()=>clearInterval(timer);
 },[load,session?.accessToken]);
 const active=useMemo(()=>assignments.find(x=>x.status==='ACTIVE'&&x.booking.session&&LIVE.has(x.booking.session.status))??null,[assignments]);
 const next=useMemo(()=>assignments.filter(x=>x.status==='ACTIVE'&&!['COMPLETED','COMPLETED_AUTO','CANCELLED'].includes(x.booking.session?.status??'')&&new Date(x.scheduledEndAt).getTime()>=Date.now()).sort((a,b)=>+new Date(a.scheduledStartAt)-+new Date(b.scheduledStartAt)).find(x=>x.id!==active?.id)??null,[assignments,active?.id]);

 const financeOverview=useMemo(()=>{
  if(!finance)return null;

  const oneOffMonthly=finance.earnings.jobs
   .filter(job=>
    job.paymentStatus==='CONFIRMED_RECEIVED'&&
    dateIsThisMonth(
     job.completedAt??
     job.confirmedAt??
     job.scheduledStartAt??
     job.declaredAt
    )
   )
   .reduce((sum,job)=>sum+Math.max(0,job.netEarnings),0);

  const monthlyContractRows=finance.contractPayouts.payouts
   .filter(payout=>
    dateIsThisMonth(
     payout.earnedAt??
     payout.paidAt??
     payout.session.serviceDate??
     payout.createdAt
    )
   );

  const contractMonthly=monthlyContractRows
   .reduce((sum,payout)=>sum+contractPayoutEarnedAmount(payout),0);

  const monthlyTotal=oneOffMonthly+contractMonthly;
  const totalEarnings=
   Math.max(0,finance.earnings.totals.netEarnings)+
   Math.max(0,finance.contractPayouts.totals.netPayoutAmount);

  const useMonthly=monthlyTotal>0;
  const contractRows=useMonthly
   ?monthlyContractRows
   :finance.contractPayouts.payouts;

  const contractMap=new Map<string,{label:string;amount:number}>();
  for(const payout of contractRows){
   const amount=contractPayoutEarnedAmount(payout);
   if(amount<=0)continue;
   const existing=contractMap.get(payout.contractId);
   const service=label(payout.contract.serviceType);
   contractMap.set(payout.contractId,{
    label:`${service} · ${payout.contract.publicCode}`,
    amount:(existing?.amount??0)+amount,
   });
  }

  const contractBreakdown=Array.from(contractMap.values())
   .sort((a,b)=>b.amount-a.amount);

  return {
   hasDeficit:finance.settlement.outstandingAmount>0,
   outstandingAmount:finance.settlement.outstandingAmount,
   overdueAmount:finance.settlement.overdueAmount,
   matchingRestricted:finance.settlement.matchingRestricted,
   currency:finance.settlement.currency||finance.earnings.currency||finance.contractPayouts.currency||'UGX',
   useMonthly,
   headlineAmount:useMonthly?monthlyTotal:totalEarnings,
   oneOffAmount:useMonthly?oneOffMonthly:Math.max(0,finance.earnings.totals.netEarnings),
   contractAmount:useMonthly?contractMonthly:Math.max(0,finance.contractPayouts.totals.netPayoutAmount),
   contractBreakdown,
  };
 },[finance]);
 return <ScrollView style={styles.screen} contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={()=>{void Promise.all([load(true),loadFinance()]);}} tintColor={theme.colors.primary}/>}>
  <Text style={styles.eyebrow}>CARETAKER HOME</Text>
  <Text style={styles.heading}>Ready to care?</Text>
  <Text style={styles.intro}>Manage your availability and see what needs your attention next.</Text>
  <AvailabilityCard/><LocationReadinessCard/>

  <View style={styles.financeHeading}>
   <Text style={styles.section}>Earnings</Text>
   <Pressable onPress={()=>router.push('/(caretaker)/earnings')}>
    <Text style={styles.link}>View details</Text>
   </Pressable>
  </View>

  <Pressable
   style={[
    styles.financeCard,
    financeOverview?.hasDeficit&&styles.financeReminderCard,
   ]}
   onPress={()=>router.push('/(caretaker)/earnings')}
  >
   {financeLoading&&!financeOverview?(
    <>
     <Text style={styles.financeEyebrow}>FINANCIAL OVERVIEW</Text>
     <Text style={styles.financeBody}>Loading your earnings…</Text>
    </>
   ):financeOverview?.hasDeficit?(
    <>
     <Text style={styles.financeAlertEyebrow}>
      {financeOverview.overdueAmount>0?'CARETAKE FEES OVERDUE':'CARETAKE FEES DUE'}
     </Text>
     <Text style={styles.financeAmount}>
      {money(financeOverview.outstandingAmount,financeOverview.currency)}
     </Text>
     <Text style={styles.financeBody}>
      {financeOverview.overdueAmount>0
       ?`${money(financeOverview.overdueAmount,financeOverview.currency)} is overdue. Open Earnings to settle your CareTake fees.`
       :'Open Earnings to review and settle the amount payable to CareTake.'}
     </Text>
     {financeOverview.matchingRestricted?(
      <Text style={styles.financeWarning}>
       New matching is restricted until your overdue balance is reduced.
      </Text>
     ):null}
     <Text style={styles.financeAction}>Review payments ›</Text>
    </>
   ):financeOverview?(
    <>
     <Text style={styles.financeEyebrow}>
      {financeOverview.useMonthly?'THIS MONTH':'TOTAL EARNINGS'}
     </Text>
     <Text style={styles.financeAmount}>
      {money(financeOverview.headlineAmount,financeOverview.currency)}
     </Text>

     {financeOverview.oneOffAmount>0?(
      <View style={styles.financeLine}>
       <Text style={styles.financeLineLabel}>One-off care</Text>
       <Text style={styles.financeLineValue}>
        {money(financeOverview.oneOffAmount,financeOverview.currency)}
       </Text>
      </View>
     ):null}

     {financeOverview.contractAmount>0?(
      <View style={styles.financeLine}>
       <Text style={styles.financeLineLabel}>Contract care</Text>
       <Text style={styles.financeLineValue}>
        {money(financeOverview.contractAmount,financeOverview.currency)}
       </Text>
      </View>
     ):null}

     {financeOverview.contractBreakdown.slice(0,2).map((row,index)=>(
      <View style={styles.contractLine} key={`${row.label}-${index}`}>
       <Text numberOfLines={1} style={styles.contractLabel}>{row.label}</Text>
       <Text style={styles.contractValue}>
        {money(row.amount,financeOverview.currency)}
       </Text>
      </View>
     ))}

     {financeOverview.contractBreakdown.length>2?(
      <Text style={styles.financeMeta}>
       +{financeOverview.contractBreakdown.length-2} more contracts in Earnings
      </Text>
     ):null}

     <Text style={styles.financeAction}>Open Earnings ›</Text>
    </>
   ):(
    <>
     <Text style={styles.financeEyebrow}>FINANCIAL OVERVIEW</Text>
     <Text style={styles.financeBody}>Open Earnings to view your payments and payouts.</Text>
     <Text style={styles.financeAction}>Open Earnings ›</Text>
    </>
   )}
  </Pressable>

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
 eyebrow:{...theme.typography.label,color:theme.colors.primary},heading:{...theme.typography.display,color:theme.colors.text,marginTop:6},
 intro:{...theme.typography.body,color:theme.colors.textSecondary,marginTop:6},section:{...theme.typography.headline,color:theme.colors.text,marginTop:26,marginBottom:10},
 row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},link:{...theme.typography.button,color:theme.colors.primary,marginTop:18},
 financeHeading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
 financeCard:{padding:18,borderRadius:theme.radius.lg,borderWidth:1,borderColor:theme.colors.border,backgroundColor:theme.colors.background,gap:7},
 financeReminderCard:{borderColor:theme.colors.danger},
 financeEyebrow:{...theme.typography.label,color:theme.colors.primary},
 financeAlertEyebrow:{...theme.typography.label,color:theme.colors.danger},
 financeAmount:{...theme.typography.display,color:theme.colors.text,marginTop:2},
 financeBody:{...theme.typography.body,color:theme.colors.textSecondary},
 financeWarning:{...theme.typography.caption,color:theme.colors.danger,marginTop:2},
 financeAction:{...theme.typography.button,color:theme.colors.primary,marginTop:4},
 financeLine:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12,marginTop:2},
 financeLineLabel:{...theme.typography.body,color:theme.colors.textSecondary},
 financeLineValue:{...theme.typography.body,color:theme.colors.text},
 contractLine:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12,paddingTop:6,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:theme.colors.border},
 contractLabel:{...theme.typography.caption,color:theme.colors.textSecondary,flex:1},
 contractValue:{...theme.typography.caption,color:theme.colors.text},
 financeMeta:{...theme.typography.caption,color:theme.colors.textTertiary},
 card:{padding:18,borderRadius:theme.radius.lg,backgroundColor:theme.colors.surface,borderWidth:1,borderColor:theme.colors.border,gap:6},
 pill:{...theme.typography.label,color:theme.colors.primary},title:{...theme.typography.headline,color:theme.colors.text},
 body:{...theme.typography.body,color:theme.colors.textSecondary},meta:{...theme.typography.caption,color:theme.colors.textTertiary},
 button:{alignSelf:'flex-start',marginTop:10,paddingHorizontal:15,paddingVertical:11,borderRadius:theme.radius.md,backgroundColor:theme.colors.primarySoft},
 primary:{backgroundColor:theme.colors.primary},buttonText:{...theme.typography.button,color:theme.colors.primary},primaryText:{color:theme.colors.textInverse}
});