'use client';
import { useCallback,useEffect,useMemo,useState } from 'react';
import { CARETAKER_SETUP_REQUIREMENTS,activate,approve,deactivate,deleteCaretaker,management,reactivate,type CaretakerSetupRequirement } from '@/lib/direct-caretaker-api';

const LABELS:Record<CaretakerSetupRequirement,string>={
  PERSONAL_DETAILS:'Personal details',
  CONTACT_DETAILS:'Contact details',
  SERVICES:'Services',
  LANGUAGES:'Languages',
  EXPERIENCE_BIO:'Experience & bio',
  EMERGENCY_CONTACT:'Emergency contact',
  PAYOUT_DESTINATION:'Payout destination',
};

function requirementCanBeApproved(
  _data: any,
  _requirement: CaretakerSetupRequirement,
) {
  return true;
}

function missingText(r:CaretakerSetupRequirement){
  switch(r){
    case 'PERSONAL_DETAILS': return 'Enter first and last name first.';
    case 'CONTACT_DETAILS': return 'Enter phone and email first.';
    case 'SERVICES': return 'Select and save at least one service first.';
    case 'LANGUAGES': return 'Add and save at least one language first.';
    case 'EXPERIENCE_BIO': return 'Enter and save the professional bio first.';
    case 'EMERGENCY_CONTACT': return 'Enter and save emergency contact name and phone first.';
    case 'PAYOUT_DESTINATION': return 'Add and verify a payout destination first.';
  }
}

export function CaretakerSetupManagement({caretakerId,onChanged}:{caretakerId:string;onChanged?:()=>void|Promise<void>}){
  const [data,setData]=useState<any>(),[busy,setBusy]=useState(''),[error,setError]=useState(''),[message,setMessage]=useState('');
  const load=useCallback(async()=>{try{setError('');setData((await management(caretakerId)).data)}catch(e){setError(e instanceof Error?e.message:'Could not load setup')}},[caretakerId]);
  useEffect(()=>{void load()},[load]);

  const approvals=useMemo(()=>new Map((data?.setupApprovals??[]).map((x:any)=>[x.requirement,x])),[data]);

  async function toggle(r:CaretakerSetupRequirement){
    const current=approvals.get(r) as any;
    const next=!current?.approved;
    if (
      next &&
      !requirementCanBeApproved(
        data,
        r,
      )
    ) {
      setError(
        missingText(r),
      );
      return;
    }
    setBusy(r);setError('');setMessage('');
    try{
      await approve(caretakerId,r,next);
      setMessage(next?LABELS[r]+' approved.':LABELS[r]+' reopened.');
      await load();await onChanged?.();
    }catch(e){setError(e instanceof Error?e.message:'Approval failed')}
    finally{setBusy('')}
  }

  async function issue(){
    if(busy)return;
    setBusy('activate');setError('');setMessage('');
    try{
      const result =
        await activate(
          caretakerId,
        );

      if (
        result?.data?.developmentCode
      ) {
        window.alert(
          'LOCAL DEVELOPMENT ACTIVATION CODE\n\n' +
          'Caretaker: ' +
          (result.data.publicCode ?? caretakerId) +
          '\nActivation code: ' +
          result.data.developmentCode +
          '\n\nUse this 6-digit code in the Caretaker activation screen or smoke test.'
        );
      }
      setMessage('One-time activation code sent. The caretaker can now create their password.');
      await load();
    }catch(e){setError(e instanceof Error?e.message:'Activation failed')}
    finally{setBusy('')}
  }

  const readiness=data?.activationReadiness;

  return <><section className="panel">
    <div className="panel-heading"><div><h2>Setup & approval</h2><p className="muted">Complete each item first, then Manager/Admin approves it.</p></div><span className="count-pill">{readiness?`${readiness.completedCount}/${readiness.totalCount}`:'â€”'}</span></div>
    <div className="queue-list">
      {CARETAKER_SETUP_REQUIREMENTS.map(r=>{
        const approved=Boolean((approvals.get(r) as any)?.approved);
        const ready =
                requirementCanBeApproved(
                  data,
                  r,
                );
        return <div className="queue-row" key={r}>
          <div><strong>{LABELS[r]}</strong><div className="muted">{approved
              ? 'Approved'
              : 'Ready for staff approval'}</div></div>
          <button type="button" className={approved?'secondary-button':'primary-button'} disabled={Boolean(busy)} onClick={()=>void toggle(r)}>
            {busy===r?'Savingâ€¦':approved?'Reopen':'Approve'}
          </button>
        </div>
      })}
    </div>
    <div style={{display:'flex',gap:10,flexWrap:'wrap',marginTop:18}}>
      {data?.operationalStatus==='INCOMPLETE_ACTIVATION'?<button type="button" className="primary-button" disabled={Boolean(busy)||!readiness?.ready} onClick={()=>void issue()}>{busy==='activate'?'Sending codeâ€¦':'Activate Caretaker'}</button>:null}
      {data?.operationalStatus==='ACTIVE'?<button type="button" disabled={Boolean(busy)} onClick={async()=>{if(confirm('Deactivate this caretaker?')){setBusy('deactivate');try{await deactivate(caretakerId);await load();await onChanged?.()}finally{setBusy('')}}}}>Deactivate</button>:null}
      {data?.operationalStatus==='DEACTIVATED'?<button type="button" disabled={Boolean(busy)} onClick={async()=>{setBusy('reactivate');try{await reactivate(caretakerId);await load();await onChanged?.()}finally{setBusy('')}}}>Reactivate</button>:null}
      <button type="button" disabled={Boolean(busy)} onClick={async()=>{if(confirm('Delete caretaker account from the product? Historical care and finance records will be retained.')){setBusy('delete');try{await deleteCaretaker(caretakerId);location.href='/caretakers'}finally{setBusy('')}}}}>Delete account</button>
    </div>
    {message?<p role="status">{message}</p>:null}{error?<p role="alert">{error}</p>:null}
  </section>

  <section className="panel"><div className="panel-heading"><h2>Ratings & feedback</h2><span className="count-pill">{data?.totalRatings??0}</span></div>
    <div className="detail-grid"><div className="detail-item"><span>Rating</span><strong>{Number(data?.rating??0).toFixed(1)}</strong></div><div className="detail-item"><span>Jobs</span><strong>{data?.totalJobs??0}</strong></div><div className="detail-item"><span>Hours</span><strong>{data?.totalHours??0}</strong></div></div>
    {(data?.feedbackReceived??[]).length===0?<p className="muted">No client ratings yet.</p>:<div className="queue-list">{(data.feedbackReceived??[]).map((x:any)=><div className="queue-row" key={x.id}><strong>{x.rating}/5</strong><span>{x.comment||'No comment'}</span><span className="muted">{new Date(x.submittedAt).toLocaleDateString()}</span></div>)}</div>}
  </section></>;
}

