export default function Skeleton({ className = '', rounded = 'rounded-lg' }) {
  return (
    <div
      role="presentation"
      aria-hidden="true"
      className={`skeleton ${rounded} ${className}`}
    />
  )
}
