import { useId } from 'react'

interface BotOrbAvatarProps {
  className?: string
  size?: number
}

/**
 * Cute 3D plush orb avatar with two vertical cream eyes.
 * Dynamically tinted with the active theme's `--app-accent` color.
 */
export function BotOrbAvatar({ className = '', size = 16 }: BotOrbAvatarProps) {
  const uid = useId().replace(/:/g, '')
  const hiId = `bot-orb-hi-${uid}`
  const shId = `bot-orb-sh-${uid}`
  const rimId = `bot-orb-rim-${uid}`

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 overflow-visible ${className}`}
      style={{ filter: 'drop-shadow(0 1px 2px rgba(0, 0, 0, 0.28))' }}
    >
      <defs>
        <radialGradient id={hiId} cx="34%" cy="26%" r="64%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.52" />
          <stop offset="45%" stopColor="#ffffff" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={shId} cx="68%" cy="76%" r="68%">
          <stop offset="0%" stopColor="#000000" stopOpacity="0" />
          <stop offset="58%" stopColor="#000000" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.42" />
        </radialGradient>
        <radialGradient id={rimId} cx="50%" cy="50%" r="50%">
          <stop offset="76%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="94%" stopColor="#ffffff" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Base sphere tinted by active theme accent */}
      <circle cx="12" cy="12" r="10.5" fill="var(--app-accent)" />
      {/* 3D spherical shading & plush highlight */}
      <circle cx="12" cy="12" r="10.5" fill={`url(#${hiId})`} />
      <circle cx="12" cy="12" r="10.5" fill={`url(#${shId})`} />
      <circle cx="12" cy="12" r="10.5" fill={`url(#${rimId})`} />

      {/* Soft eye shadows */}
      <rect
        x="7.1"
        y="11.4"
        width="3.8"
        height="5.4"
        rx="1.9"
        transform="rotate(-7 9 14.1)"
        fill="rgba(0, 0, 0, 0.22)"
      />
      <rect
        x="13.5"
        y="11.4"
        width="3.8"
        height="5.4"
        rx="1.9"
        transform="rotate(7 15.4 14.1)"
        fill="rgba(0, 0, 0, 0.22)"
      />

      {/* Two cream capsule eyes */}
      <rect
        x="7"
        y="10.9"
        width="3.8"
        height="5.4"
        rx="1.9"
        transform="rotate(-7 8.9 13.6)"
        fill="#FAF4E8"
      />
      <rect
        x="13.4"
        y="10.9"
        width="3.8"
        height="5.4"
        rx="1.9"
        transform="rotate(7 15.3 13.6)"
        fill="#FAF4E8"
      />
    </svg>
  )
}
