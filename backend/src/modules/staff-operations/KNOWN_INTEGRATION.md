# Important integration note

The controller is protected by both:

```ts
JwtAuthGuard
StaffPermissionsGuard
```

Your JwtStrategy must expose the authenticated user as:

```ts
{
  id: userId,
  role,
  sessionId
}
```

If it currently returns `userId` instead of `id`, normalize JwtStrategy once
rather than patching every controller.

The package assumes the corrected V2 Prisma relation names currently in
`caretake_schema_corrected.prisma`.
