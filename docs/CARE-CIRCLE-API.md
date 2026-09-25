# Care Circle API

All endpoints require a valid authenticated `Role.CLIENT` session.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/mobile/care-circle/recipients` | List owned + shared recipients |
| GET | `/mobile/care-circle/invitations` | Invitations addressed to current Client |
| GET | `/mobile/care-circle/recipients/:recipientId` | Members + pending invitations |
| POST | `/mobile/care-circle/recipients/:recipientId/invitations` | Invite family member |
| POST | `/mobile/care-circle/invitations/:id/accept` | Accept and create membership |
| POST | `/mobile/care-circle/invitations/:id/decline` | Decline |
| POST | `/mobile/care-circle/invitations/:id/revoke` | Revoke pending invitation |

## Invitation body

```json
{
  "inviteePhone": "0700000000"
}
```

or

```json
{
  "inviteeEmail": "family@example.com"
}
```

## Source-of-truth rule

A Care Circle member does not receive a duplicate `CareRecipient`, `Booking`, or
`Session`. Membership grants access to the existing recipient and, through that recipient,
the existing care history and sessions.
