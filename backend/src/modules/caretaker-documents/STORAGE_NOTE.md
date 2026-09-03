# Private document storage

This module deliberately stores only object metadata:

```text
storageKey
fileName
mimeType
fileSize
```

Do NOT expose `storageKey` as a public URL.

Production flow should be:

```text
Staff web
  -> API requests short-lived upload authorization
  -> browser uploads directly to private Cloudflare R2/object storage
  -> API stores resulting storageKey
  -> staff review endpoint obtains a short-lived signed download URL
```

The R2 signed-upload/download API is a separate infrastructure block. Until it
is installed, only trusted staff/server code should create document metadata.

Do not put caretaker IDs, names, phone numbers, national ID numbers or medical
details in object storage keys. Use random UUID/cuid object keys.
