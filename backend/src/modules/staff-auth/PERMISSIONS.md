# Staff permissions

Use:

```ts
@UseGuards(JwtAuthGuard, StaffPermissionsGuard)
@StaffPermissions(StaffPermission.CT_REGISTER)
```

The guard requires:
- MANAGER or ADMIN role
- ACTIVE StaffProfile
- every declared non-revoked StaffPermission

Examples:
- CT_REGISTER
- MATCHING_MANAGE
- CONTRACT_MANAGE
- INCIDENT_REVIEW
- COMPENSATION_MANAGE
- PRICING_MANAGE
- STAFF_MANAGE
- SYSTEM_CONFIG_MANAGE
- AUDIT_VIEW
