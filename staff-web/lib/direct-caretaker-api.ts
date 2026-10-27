import { apiFetch, patchJson, postJson } from '@/lib/api';
export const CARETAKER_SETUP_REQUIREMENTS=['PERSONAL_DETAILS','CONTACT_DETAILS','SERVICES','LANGUAGES','EXPERIENCE_BIO','EMERGENCY_CONTACT','PAYOUT_DESTINATION'] as const;
export type CaretakerSetupRequirement=(typeof CARETAKER_SETUP_REQUIREMENTS)[number];
export const createCaretaker=(body:any)=>postJson<any>('/staff/caretakers/direct',body);
export const management=(id:string)=>apiFetch<any>(`/staff/caretakers/${id}/management`);
export const updateCaretaker=(id:string,body:any)=>patchJson<any>(`/staff/caretakers/${id}/direct-profile`,body);
export const approve=(id:string,r:CaretakerSetupRequirement,approved:boolean)=>apiFetch<any>(`/staff/caretakers/${id}/setup/${r}`,{method:'PUT',body:JSON.stringify({approved})});
export const activate=(id:string)=>postJson<any>(`/staff/caretakers/${id}/activate`,{});
export const deactivate=(id:string)=>postJson<any>(`/staff/caretakers/${id}/deactivate`,{});
export const reactivate=(id:string)=>postJson<any>(`/staff/caretakers/${id}/reactivate`,{});
export const deleteCaretaker=(id:string)=>apiFetch<any>(`/staff/caretakers/${id}`,{method:'DELETE'});

export const missingCaretakerPhotos=()=>apiFetch<any>('/staff/caretakers/missing-profile-photos');
