# Caretaker Candidate → Registration → Activation

```text
Physical interview candidate
        |
        v
POST /staff/caretaker-candidates
        |
        v
INTERVIEW_PENDING
        |
        v
PATCH /staff/caretaker-candidates/:id/interview
        |
        v
INTERVIEWED
   |          |
   |          +--> NEEDS_REVIEW
   |
   +--> REJECTED
   |
   v
POST /staff/caretaker-candidates/:id/approve-register
        |
        +--> User(role=CARETAKER, passwordHash=null)
        +--> CaretakerProfile(INCOMPLETE_ACTIVATION)
        +--> CT-xxxx public code
        +--> approved CaretakerService rows
        +--> optional CaretakerLanguage rows
        +--> CARETAKER_ACTIVATION OTP hash
        +--> Candidate REGISTERED
        |
        v
activation email sent
        |
        v
POST /auth/caretaker/activate
        |
        +--> verify 6-digit code
        +--> CT chooses own password
        +--> emailVerified=true
        +--> CaretakerStatus.ACTIVE
        |
        v
normal CARETAKER login enabled
```

Staff never creates or sees the caretaker password.
