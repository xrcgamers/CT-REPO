# Care Circle Prisma schema additions

Do not copy an old whole schema over the current repository schema.
Merge these declarations into the current `backend/prisma/schema.prisma`.

## 1. Add enum





## 2. Add models


model CareCircleMembership {
  id                String   @id @default(cuid())
  careRecipientId   String
  memberUserId      String
  invitedByUserId   String

  acceptedAt DateTime @default(now())
  revokedAt  DateTime?

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  careRecipient CareRecipient @relation(
    fields: [careRecipientId],
    references: [id],
    onDelete: Cascade
  )

  memberUser User @relation(
    "CareCircleMember",
    fields: [memberUserId],
    references: [id],
    onDelete: Cascade
  )

  invitedByUser User @relation(
    "CareCircleInvitedBy",
    fields: [invitedByUserId],
    references: [id],
    onDelete: Restrict
  )

  @@unique([careRecipientId, memberUserId])
  @@index([memberUserId])
  @@index([careRecipientId])
  @@map("care_circle_memberships")
}

model CareCircleInvitation {
  id                String @id @default(cuid())
  careRecipientId   String
  invitedByUserId   String
  invitedUserId     String?

  inviteeEmail String?
  inviteePhone String?

  status CareCircleInvitationStatus @default(PENDING)

  expiresAt  DateTime
  acceptedAt DateTime?
  declinedAt DateTime?
  revokedAt  DateTime?

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  careRecipient CareRecipient @relation(
    fields: [careRecipientId],
    references: [id],
    onDelete: Cascade
  )

  invitedByUser User @relation(
    "CareCircleInvitationCreator",
    fields: [invitedByUserId],
    references: [id],
    onDelete: Restrict
  )

  invitedUser User? @relation(
    "CareCircleInvitationTarget",
    fields: [invitedUserId],
    references: [id],
    onDelete: SetNull
  )

  @@index([careRecipientId])
  @@index([invitedUserId, status])
  @@index([inviteeEmail, status])
  @@index([inviteePhone, status])
  @@map("care_circle_invitations")
}
```

## 3. Add relations to `CareRecipient`

Inside the existing `model CareRecipient` add:

```prisma
careCircleMemberships CareCircleMembership[]
careCircleInvitations CareCircleInvitation[]
```

Do not remove the existing `client User` owner relation. The original Client remains the
recipient creator/owner; Care Circle membership grants shared access without cloning the
recipient.

## 4. Add relations to `User`

Inside the existing `model User` add:

```prisma
careCircleMemberships CareCircleMembership[] @relation("CareCircleMember")
careCircleMembershipInvites CareCircleMembership[] @relation("CareCircleInvitedBy")
careCircleInvitationsCreated CareCircleInvitation[] @relation("CareCircleInvitationCreator")
careCircleInvitationsReceived CareCircleInvitation[] @relation("CareCircleInvitationTarget")


## 5. Important

After merging the schema additions, do NOT create another migration with `db push`.
The package already contains:

`backend/prisma/migrations/20260912100000_care_circle_foundation/migration.sql`

Run normal Prisma validation/migration commands only.
