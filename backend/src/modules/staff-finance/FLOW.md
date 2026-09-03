# Finance intervention rules

```text
Staff Finance Queue
      |
      +--> Physical payment dispute
      |       |
      |       +--> confirm received
      |       +--> partially confirm
      |       +--> cancel
      |       +--> remain disputed
      |
      +--> Commission obligation
      |       |
      |       +--> due
      |       +--> overdue
      |       +--> disputed
      |       +--> waived
      |
      +--> Ledger correction
      |       |
      |       +--> append adjustment
      |       +--> append reversal
      |
      +--> Flutterwave transaction
              |
              +--> flag for server verification
```

Never:
- delete ledger history
- change a successful payment transaction back to pending
- silently change a paid commission obligation
- edit historical ledger amounts in place
