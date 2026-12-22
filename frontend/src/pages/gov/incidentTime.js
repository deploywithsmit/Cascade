export function stamp(value) {
  if (!value) return 'Pending'
  return new Date(
    typeof value === 'number' ? value * 1000 : value,
  ).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
}
