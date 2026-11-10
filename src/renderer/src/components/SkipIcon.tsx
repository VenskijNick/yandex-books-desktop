export function SkipIcon({
  direction,
  seconds,
  size = 26
}: {
  direction: 'back' | 'forward'
  seconds: number
  size?: number
}) {
  const mirror = direction === 'forward' ? 'translate(24 0) scale(-1 1)' : undefined
  const label = String(seconds)
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="skip-icon">
      <g
        transform={mirror}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 4.2A8.6 8.6 0 1 1 4.55 8.5" />
        <path d="M14.4 1.9 12 4.2l2.4 2.3" />
      </g>
      <text
        x="12"
        y="16.1"
        textAnchor="middle"
        fontSize={label.length > 2 ? 6.2 : 7.6}
        fontWeight={700}
        fill="currentColor"
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        {label}
      </text>
    </svg>
  )
}
