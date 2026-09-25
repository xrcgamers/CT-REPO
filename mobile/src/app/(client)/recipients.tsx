import { useCaretakeTheme } from '@/hooks/use-caretake-theme';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import {
  createCareRecipient,
  deleteCareRecipient,
  listCareRecipients,
  updateCareRecipient,
} from '@/lib/booking-api';
import { useAuth } from '@/context/auth-context';
import type { CareRecipient } from '@/types/booking';

type Form = {
  firstName:string; lastName:string; dateOfBirth:string; relationship:string;
  medicalNotes:string; allergies:string; emergencyInstructions:string; specialNeeds:string;
};
const empty:Form={firstName:'',lastName:'',dateOfBirth:'',relationship:'',medicalNotes:'',allergies:'',emergencyInstructions:'',specialNeeds:''};

export default function RecipientsScreen(){
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  const { session } = useAuth();
  const accessToken = session?.accessToken ?? '';
  const [items,setItems]=useState<CareRecipient[]>([]);
  const [editing,setEditing]=useState<CareRecipient|null>(null);
  const [form,setForm]=useState<Form>(empty);
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');

  const load=useCallback(async()=>{
    setLoading(true); setError('');
    try{ const r=await listCareRecipients(accessToken); setItems(r.data??[]); }
    catch(e){ setError(e instanceof Error?e.message:'We could not load your care recipients.'); }
    finally{ setLoading(false); }
  },[]);
  useEffect(()=>{void load();},[load]);

  function beginAdd(){setEditing(null);setForm(empty);setError('');}
  function beginEdit(r:CareRecipient){
    setEditing(r);
    setForm({
      firstName:r.firstName??'',lastName:r.lastName??'',dateOfBirth:r.dateOfBirth??'',
      relationship:r.relationship??'',medicalNotes:r.medicalNotes??'',allergies:r.allergies??'',
      emergencyInstructions:r.emergencyInstructions??'',specialNeeds:r.specialNeeds??''
    });
    setError('');
  }
  const val=(s:string)=>s.trim()||undefined;
  async function save(){
    if(saving)return;
    if(form.firstName.trim().length<2){setError('First name must be at least 2 characters.');return;}
    setSaving(true);setError('');
    const payload={
      firstName:form.firstName.trim(),lastName:val(form.lastName),dateOfBirth:val(form.dateOfBirth),
      relationship:val(form.relationship),medicalNotes:val(form.medicalNotes),allergies:val(form.allergies),
      emergencyInstructions:val(form.emergencyInstructions),specialNeeds:val(form.specialNeeds),isActive:true
    };
    try{
      if(editing) await updateCareRecipient(accessToken,editing.id,payload);
      else await createCareRecipient(accessToken,payload);
      setEditing(null);setForm(empty);await load();
    }catch(e){setError(e instanceof Error?e.message:'We could not save this care recipient.');}
    finally{setSaving(false);}
  }
  function remove(r:CareRecipient){
    Alert.alert('Remove care recipient',`Remove ${r.firstName}? Existing care history is not changed.`,[
      {text:'Cancel',style:'cancel'},
      {text:'Remove',style:'destructive',onPress:()=>void (async()=>{
        try{await deleteCareRecipient(accessToken,r.id);if(editing?.id===r.id){setEditing(null);setForm(empty);}await load();}
        catch(e){setError(e instanceof Error?e.message:'We could not remove this care recipient.');}
      })()}
    ]);
  }
  const field=(key:keyof Form,label:string,multiline=false,placeholder?:string)=>(
    <View style={styles.field}><Text style={styles.label}>{label}</Text>
      <TextInput value={form[key]} onChangeText={v=>setForm(p=>({...p,[key]:v}))}
        style={[styles.input,multiline&&styles.multiline]} multiline={multiline}
        placeholder={placeholder} placeholderTextColor={theme.colors.textSecondary} maxLength={key==='allergies'?1000:key==='relationship'?100:key==='firstName'||key==='lastName'?100:2000}/>
    </View>
  );

  return <ScrollView contentContainerStyle={styles.page}>
    <View style={styles.header}><View><Text style={styles.eyebrow}>PEOPLE</Text><Text style={styles.title}>Care recipients</Text>
      <Text style={styles.copy}>Manage the people you book care for.</Text></View>
      <Pressable style={styles.secondary} onPress={()=>router.replace('/(client)/account' as any)}><Text style={styles.secondaryText}>Back to Account</Text></Pressable>
    </View>

    <View style={styles.card}>
      <Text style={styles.sectionTitle}>{editing?'Edit care recipient':'Add care recipient'}</Text>
      {field('firstName','First name')}
      {field('lastName','Last name')}
      {field('dateOfBirth','Date of birth',false,'YYYY-MM-DD')}
      {field('relationship','Relationship',false,'e.g. Mother, Son, Self')}
      {field('medicalNotes','Medical notes',true)}
      {field('allergies','Allergies',true)}
      {field('specialNeeds','Special needs',true)}
      {field('emergencyInstructions','Emergency instructions',true)}
      {!!error&&<Text style={styles.error}>{error}</Text>}
      <View style={styles.row}>
        <Pressable style={styles.primary} disabled={saving} onPress={()=>void save()}><Text style={styles.primaryText}>{saving?'Saving…':editing?'Save changes':'Add recipient'}</Text></Pressable>
        {editing&&<Pressable style={styles.secondary} onPress={beginAdd}><Text style={styles.secondaryText}>Cancel edit</Text></Pressable>}
      </View>
    </View>

    <Text style={styles.sectionTitle}>Your care recipients</Text>
    {loading?<Text style={styles.copy}>Loading…</Text>:items.length===0?<Text style={styles.copy}>No care recipients yet. Add the first person above.</Text>:
      items.map(r=><View key={r.id} style={styles.card}>
        <Text style={styles.name}>{r.firstName}{r.lastName?` ${r.lastName}`:''}</Text>
        {!!r.relationship&&<Text style={styles.copy}>{r.relationship}</Text>}
        <View style={styles.row}>
          <Pressable style={styles.secondary} onPress={()=>beginEdit(r)}><Text style={styles.secondaryText}>Edit</Text></Pressable>
          <Pressable style={styles.danger} onPress={()=>remove(r)}><Text style={styles.dangerText}>Remove</Text></Pressable>
        </View>
      </View>)}
  </ScrollView>;
}
function createStyles(theme: ReturnType<typeof useCaretakeTheme>) { return StyleSheet.create({
  page:{padding:20,paddingBottom:80,gap:16,backgroundColor:'theme.colors.background'},
  header:{gap:12},eyebrow:{fontSize:12,fontWeight:'800',letterSpacing:1,color:theme.colors.primary},title:{fontSize:30,fontWeight:'800',color:theme.colors.text},
  copy:{fontSize:15,lineHeight:21,color:theme.colors.textSecondary},card:{backgroundColor:theme.colors.surface,borderRadius:16,padding:16,gap:12},
  sectionTitle:{fontSize:19,fontWeight:'800',color:theme.colors.text},field:{gap:6},label:{fontSize:14,fontWeight:'700',color:theme.colors.text},
  input:{borderWidth:1,borderColor:'theme.colors.border',borderRadius:10,paddingHorizontal:12,paddingVertical:11,backgroundColor:theme.colors.surface,color:theme.colors.text},
  multiline:{minHeight:82,textAlignVertical:'top'},row:{flexDirection:'row',gap:10,flexWrap:'wrap'},
  primary:{backgroundColor:'theme.colors.text',borderRadius:10,paddingHorizontal:16,paddingVertical:12},primaryText:{color:theme.colors.textInverse,fontWeight:'800'},
  secondary:{borderWidth:1,borderColor:'theme.colors.border',borderRadius:10,paddingHorizontal:14,paddingVertical:11},secondaryText:{fontWeight:'700',color:theme.colors.text},
  danger:{borderWidth:1,borderColor:'theme.colors.danger',borderRadius:10,paddingHorizontal:14,paddingVertical:11},dangerText:{color:'theme.colors.danger',fontWeight:'800'},
  error:{color:'theme.colors.danger',fontSize:14},name:{fontSize:18,fontWeight:'800',color:theme.colors.text}
}); }