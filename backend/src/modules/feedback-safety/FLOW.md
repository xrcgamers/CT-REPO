# Feedback and Safety V2

## Feedback
- Client only.
- One feedback record per completed Session.
- Rating 1-5.
- Editable for 48 hours.
- Every create/edit recalculates CaretakerProfile.rating and totalRatings.

## Complaint
- Client or CT may file against a booking/session they participated in.
- Formal operational dispute.
- CT can submit a response.
- Manager/Admin lifecycle handling comes in the staff-web block.

## Incident
- Client or CT may report against a booking/session they participated in.
- LOW / MODERATE => OPEN.
- HIGH / CRITICAL => ACTION_REQUIRED immediately.
- Staff notification delivery is the next notification block.

## Evidence
The schema already has ComplaintEvidence and IncidentEvidence.
Uploads are intentionally deferred until private object-storage/signed-upload
support is wired, rather than accepting public file URLs.
