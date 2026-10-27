
export type CaretakeContractStatus =
  | 'DRAFT'
  | 'PENDING_STAFF_APPROVAL'
  | 'PENDING_CT_CONFIRMATION'
  | 'PENDING_CLIENT_ACCEPTANCE'
  | 'ACTIVE'
  | 'PAUSED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'TERMINATED';

export type CaretakeContractSessionStatus =
  | 'SCHEDULED'
  | 'CLIENT_CONFIRMED'
  | 'TIME_CHANGE_REQUESTED'
  | 'RELIEF_REQUESTED'
  | 'RELIEF_MATCHING'
  | 'CONFIRMED'
  | 'CANCELLED_BY_CLIENT'
  | 'SERVICE_FAILURE'
  | 'COMPLETED';

export type ContractPresentation = {
  title: string;
  description: string;
  bucket: 'ACTION' | 'PROCESSING' | 'ACTIVE' | 'PAST';
};

export function contractPresentation(status: string): ContractPresentation {
  switch (status as CaretakeContractStatus) {
    case 'DRAFT':
      return { title: 'Draft', description: 'This recurring care request has not been submitted yet.', bucket: 'ACTION' };
    case 'PENDING_STAFF_APPROVAL':
      return { title: 'Waiting for CareTake approval', description: 'Your request was submitted and is being reviewed by CareTake.', bucket: 'PROCESSING' };
    case 'PENDING_CT_CONFIRMATION':
      return { title: 'Waiting for caretaker confirmation', description: 'CareTake is matching the full schedule or waiting for the selected caretaker to confirm it.', bucket: 'PROCESSING' };
    case 'PENDING_CLIENT_ACCEPTANCE':
      return { title: 'Your confirmation is needed', description: 'Review the proposed recurring-care arrangement and confirm it to continue.', bucket: 'ACTION' };
    case 'ACTIVE':
      return { title: 'Active', description: 'Your recurring care arrangement is active.', bucket: 'ACTIVE' };
    case 'PAUSED':
      return { title: 'Paused', description: 'Care under this contract is temporarily paused. Open the contract for the latest details.', bucket: 'ACTION' };
    case 'COMPLETED':
      return { title: 'Completed', description: 'This recurring care arrangement has ended successfully.', bucket: 'PAST' };
    case 'CANCELLED':
      return { title: 'Cancelled', description: 'This recurring care arrangement was cancelled. Its history remains available.', bucket: 'PAST' };
    case 'TERMINATED':
      return { title: 'Closed', description: 'CareTake closed this recurring care arrangement. Its history remains available.', bucket: 'PAST' };
    default:
      return { title: 'Contract update', description: 'Open this contract to review its current state.', bucket: 'ACTION' };
  }
}

export function contractSessionPresentation(status: string) {
  switch (status as CaretakeContractSessionStatus) {
    case 'SCHEDULED': return { title: 'Scheduled', description: 'This care visit is scheduled.' };
    case 'CLIENT_CONFIRMED': return { title: 'Confirmed by you', description: 'You confirmed this care visit.' };
    case 'TIME_CHANGE_REQUESTED': return { title: 'Time change requested', description: 'A proposed time change is waiting for a response.' };
    case 'RELIEF_REQUESTED': return { title: 'Relief requested', description: 'A replacement caretaker has been requested for this visit.' };
    case 'RELIEF_MATCHING': return { title: 'Finding a relief caretaker', description: 'CareTake is finding a suitable replacement for this visit.' };
    case 'CONFIRMED': return { title: 'Confirmed', description: 'This care visit is confirmed.' };
    case 'CANCELLED_BY_CLIENT': return { title: 'Cancelled by you', description: 'You cancelled this care visit.' };
    case 'SERVICE_FAILURE': return { title: 'Service issue', description: 'This visit could not be completed as planned. Open it for details.' };
    case 'COMPLETED': return { title: 'Completed', description: 'This care visit was completed.' };
    default: return { title: 'Session update', description: 'Open this visit to review its current state.' };
  }
}
