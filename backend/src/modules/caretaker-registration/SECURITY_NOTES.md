# Security notes

- Candidate creation/approval requires `StaffPermission.CT_REGISTER`.
- CT activation code is six digits, bcrypt-hashed, single-use, 24-hour expiry.
- Maximum 5 failed activation attempts.
- Caretaker account exists but cannot receive assignments while
  `INCOMPLETE_ACTIVATION`.
- Staff never selects the caretaker password.
- Existing user phone/email collisions are rejected.
- Approved services are stored individually in `CaretakerService`.
- `CaretakerDocument` remains the source of truth for verified/expired
  certifications. Document upload/verification is intentionally the next CT
  management sub-block.
- Email is required at approve/register time because SMS transport has not yet
  been implemented.
