Append this to `app/globals.css`:

```css
.secondary-button,
.danger-button {
  border-radius: 10px;
  padding: 10px 14px;
  font-weight: 700;
}

.secondary-button {
  border: 1px solid var(--border);
  background: white;
  color: var(--text);
}

.danger-button {
  border: 1px solid #e6bcbc;
  background: var(--danger-soft);
  color: var(--danger);
}

.action-row {
  margin-top: 14px;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 50;
  background: rgb(10 20 20 / 0.48);
  display: grid;
  place-items: center;
  padding: 20px;
}

.modal-card {
  width: min(520px, 100%);
  background: white;
  border-radius: 16px;
  padding: 22px;
  box-shadow: 0 20px 80px rgb(0 0 0 / 0.2);
  display: grid;
  gap: 16px;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.field {
  display: grid;
  gap: 7px;
  font-weight: 650;
  font-size: 13px;
}

.field input,
.field select,
.field textarea {
  width: 100%;
  border: 1px solid var(--border);
  border-radius: 9px;
  padding: 10px 12px;
  outline: 0;
  background: white;
}

.detail-grid {
  display: grid;
  grid-template-columns:
    repeat(auto-fit, minmax(160px, 1fr));
  gap: 18px;
}

.detail-item {
  display: grid;
  gap: 6px;
}

.detail-item > span {
  color: var(--muted);
  font-size: 12px;
}
```
