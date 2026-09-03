export function ReasonField({
  value,
  onChange,
  label = 'Reason',
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
}) {
  return (
    <label className="field">
      {label}
      <textarea
        required
        minLength={3}
        maxLength={2000}
        rows={4}
        value={value}
        onChange={(e) =>
          onChange(e.target.value)
        }
      />
    </label>
  );
}
