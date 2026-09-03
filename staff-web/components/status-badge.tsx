export function StatusBadge({
  value,
}: {
  value?: string | null;
}) {
  if (!value) return null;

  const normalized = value.toLowerCase();

  return (
    <span
      className={`status status-${normalized}`}
    >
      {value.replaceAll('_', ' ')}
    </span>
  );
}
