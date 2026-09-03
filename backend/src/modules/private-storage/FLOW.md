# Private file flow

## Upload

```text
Mobile / Staff Web
      |
      | metadata: mimeType + fileSize
      v
NestJS authorization check
      |
      | random resource-scoped object key
      v
10-minute signed PUT URL
      |
      v
Client uploads directly to private R2
      |
      v
Client calls COMPLETE endpoint
      |
      v
NestJS HEAD request verifies:
- object exists
- declared size matches
- declared content type matches
      |
      v
Database marks/creates evidence
```

## Download

```text
Mobile / Staff Web
      |
      v
NestJS resource/participant authorization
      |
      v
5-minute signed GET URL
      |
      v
Private R2 object
```

The API never returns permanent public object URLs.
