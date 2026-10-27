'use client';
import Link from 'next/link';
import { FormEvent,useCallback,useEffect,useState } from 'react';
import { StaffShell } from '@/components/staff-shell';
import { StatusBadge } from '@/components/status-badge';
import { apiFetch } from '@/lib/api';
import { createCaretaker } from '@/lib/direct-caretaker-api';
const TYPES=[['BABY_CARE','Baby care'],['ELDERLY_CARE','Elderly care'],['SPECIAL_NEEDS_CARE','Special needs care'],['HOME_CARE','Home care']] as const;
export default function CaretakersPage(){
const [rows,setRows]=useState<any[]>([]),[show,setShow]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[services,setServices]=useState<string[]>(['HOME_CARE']);
const load=useCallback(async()=>{try{const r=await apiFetch<any>('/staff/users?role=CARETAKER&q=&limit=50');setRows(r.data??[])}catch(e){setError(e instanceof Error?e.message:'Load failed')}},[]);
useEffect(()=>{void load()},[load]);
async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setError('');try{const f=new FormData(e.currentTarget),langs=String(f.get('languages')||'en:English').split(',').map(x=>x.trim()).filter(Boolean).map(x=>{const [c,...n]=x.split(':');return{languageCode:c.trim(),languageName:(n.join(':')||c).trim()}});const r=await createCaretaker({firstName:String(f.get('firstName')),lastName:String(f.get('lastName')),phone:String(f.get('phone')),email:String(f.get('email')),residentialLocation:String(f.get('residentialLocation')||''),emergencyContact:String(f.get('emergencyContact')||''),emergencyPhone:String(f.get('emergencyPhone')||''),yearsOfExperience:Number(f.get('yearsOfExperience')||0),professionalBio:String(f.get('professionalBio')||''),serviceTypes:services,languages:langs});await load();window.location.href=`/caretakers/${r.data.caretakerId}`}catch(e){setError(e instanceof Error?e.message:'Registration failed')}finally{setBusy(false)}}
return <StaffShell title="Caretakers" subtitle="Register and manage CareTake caretakers directly. Candidate intake is no longer part of the active workflow.">
<section className="panel"><div className="panel-heading"><div><h2>Caretaker management</h2><p className="muted">Create the caretaker, approve setup, then send the one-time activation code.</p></div>
            <Link
              href="/caretakers/photos"
              className="button"
            >
              Profile photo queue
            </Link>
<button className="primary-button" onClick={()=>setShow(!show)}>{show?'Close':'+ Add Caretaker'}</button></div>
{show?<form onSubmit={submit} style={{display:'grid',gap:14,marginTop:16}}><div className="detail-grid">
<label className="field">First name<input required name="firstName"/></label><label className="field">Last name<input required name="lastName"/></label><label className="field">Phone<input required name="phone" placeholder="+2567..."/></label><label className="field">Email<input required type="email" name="email"/></label><label className="field">Residential location<input name="residentialLocation"/></label><label className="field">Emergency contact<input name="emergencyContact"/></label><label className="field">Emergency phone<input name="emergencyPhone"/></label><label className="field">Experience years<input type="number" min="0" name="yearsOfExperience" defaultValue="0"/></label></div>
<label className="field">Professional bio<textarea name="professionalBio" rows={4}/></label>
<div><strong>Services</strong><div style={{display:'flex',gap:10,flexWrap:'wrap',marginTop:8}}>{TYPES.map(([v,l])=><label key={v}><input type="checkbox" checked={services.includes(v)} onChange={()=>setServices(x=>x.includes(v)?x.filter(y=>y!==v):[...x,v])}/>{' '}{l}</label>)}</div></div>
<label className="field">Languages<input name="languages" defaultValue="en:English" placeholder="en:English, lg:Luganda"/></label>
<button className="primary-button" disabled={busy}>{busy?'Creating...':'Create Caretaker'}</button></form>:null}{error?<p role="alert">{error}</p>:null}</section>
<section className="panel"><div className="panel-heading"><h2>Registered caretakers</h2><span className="count-pill">{rows.length}</span></div><div className="queue-list">{rows.map(r=><div className="queue-row" key={r.id}><div><strong>{[r.firstName,r.lastName].filter(Boolean).join(' ')}</strong><div className="muted">{r.caretakerProfile?.publicCode??'â€”'} Â· {r.phone??r.email??'â€”'}</div></div><StatusBadge value={r.caretakerProfile?.operationalStatus??r.status}/>{r.caretakerProfile?.id?<Link className="button" href={`/caretakers/${r.caretakerProfile.id}`}>Manage</Link>:null}</div>)}</div></section>
</StaffShell>}
