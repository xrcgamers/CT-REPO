# MatchingModule patch

`StaffOverridesService` reuses the authoritative `MatchingService.startMatching`
method.

Make sure `MatchingModule` exports `MatchingService`:

```ts
@Module({
  // ...
  exports: [
    MatchingService,
  ],
})
export class MatchingModule {}
```

Do not create a second MatchingService provider inside StaffOverridesModule.
