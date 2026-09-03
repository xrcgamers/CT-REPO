# Link list rows to detail pages

After the operations pages compile, update the existing table/list cells to use
Next `Link`:

Bookings:
```tsx
<Link href={`/bookings/${row.id}`}>{row.publicCode}</Link>
```

Live operations:
```tsx
<Link href={`/live-operations/${row.id}`}>{row.publicCode}</Link>
```

Contracts:
```tsx
<Link href={`/contracts/${row.id}`}>{row.publicCode ?? row.id}</Link>
```

Caretakers:
```tsx
<Link href={`/caretakers/${row.caretakerProfile?.id}`}>...</Link>
```

Safety:
```tsx
<Link href={`/safety/complaints/${row.id}`}>...</Link>
<Link href={`/safety/incidents/${row.id}`}>...</Link>
```
