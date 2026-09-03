# Caretake commission payment flow

1. CT has DUE / OVERDUE CommissionObligation records.
2. CT starts one aggregate Flutterwave payment.
3. Backend atomically:
   - creates PaymentTransaction
   - creates PaymentTransactionItem rows
   - moves selected obligations to PAYMENT_PENDING
4. Backend calls Flutterwave Standard `/v3/payments`.
5. API returns hosted checkout URL to the CT app.
6. CT completes Mobile Money/other enabled Flutterwave checkout method.
7. Flutterwave sends signed webhook.
8. Caretake verifies HMAC-SHA256 webhook signature over raw body.
9. Webhook only queues verification and responds 200 quickly.
10. Worker calls `/v3/transactions/{id}/verify`.
11. Caretake verifies:
    - tx_ref matches
    - status is successful
    - currency matches
    - verified amount >= expected transaction amount
12. Only then:
    - PaymentTransaction => SUCCESSFUL
    - CommissionObligation.amountPaid increases
    - fully settled obligations => PAID
    - COMMISSION_PAYMENT ledger rows are appended

PostgreSQL remains the source of truth. Flutterwave webhook data by
itself never marks commission paid.
