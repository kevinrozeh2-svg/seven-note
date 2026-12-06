import React, { useId } from 'react'

export type LinkBrandId = 'airbnb' | 'instagram'

export const CUSTOM_BRAND_EMOJI_TOKENS: Record<LinkBrandId, string> = {
  airbnb: ':airbnb:',
  instagram: ':instagram:'
}

const BRAND_LOGO_DATA_URIS: Record<LinkBrandId, string> = {
  airbnb:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none'%3E%3Crect width='24' height='24' rx='6' fill='%23FF5A5F'/%3E%3Cpath d='M12 16.95C10.05 19.25 6.8 19.4 5.7 17.45C4.85 15.9 5.4 13.5 6.85 10.95C8.2 8.55 9.95 5.85 10.9 4.85C11.5 4.2 12.5 4.2 13.1 4.85C14.05 5.85 15.8 8.55 17.15 10.95C18.6 13.5 19.15 15.9 18.3 17.45C17.2 19.4 13.95 19.25 12 16.95Z' stroke='%23FFFFFF' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round'/%3E%3Cpath d='M12 16.95C10.45 15.2 10 13.7 10.3 12.6C10.55 11.75 11.2 11.25 12 11.25C12.8 11.25 13.45 11.75 13.7 12.6C14 13.7 13.55 15.2 12 16.95Z' stroke='%23FFFFFF' stroke-width='1.65' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E",
  instagram:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none'%3E%3Cdefs%3E%3CradialGradient id='g' cx='30%25' cy='107%25' r='150%25'%3E%3Cstop offset='0%25' stop-color='%23FDF497'/%3E%3Cstop offset='5%25' stop-color='%23FDF497'/%3E%3Cstop offset='45%25' stop-color='%23FD5949'/%3E%3Cstop offset='60%25' stop-color='%23D6249F'/%3E%3Cstop offset='90%25' stop-color='%23285AEB'/%3E%3C/radialGradient%3E%3C/defs%3E%3Crect width='24' height='24' rx='6' fill='url(%23g)'/%3E%3Crect x='4.8' y='4.8' width='14.4' height='14.4' rx='4' stroke='%23FFFFFF' stroke-width='1.75'/%3E%3Ccircle cx='12' cy='12' r='3.2' stroke='%23FFFFFF' stroke-width='1.75'/%3E%3Ccircle cx='16.1' cy='7.9' r='1' fill='%23FFFFFF'/%3E%3C/svg%3E"
}

export function getCustomEmojiBrand(raw: unknown): LinkBrandId | null {
  if (typeof raw !== 'string') return null
  const clean = raw.trim().toLowerCase()
  if (clean === ':airbnb:') return 'airbnb'
  if (clean === ':instagram:') return 'instagram'
  return null
}

export function getBrandLogoDataUri(brand: LinkBrandId): string {
  return BRAND_LOGO_DATA_URIS[brand]
}

export interface LinkBrandInfo {
  id: LinkBrandId
  name: string
  accentColor: string
}

const AIRBNB_HOST_RE = /^(?:[a-z0-9-]+\.)*(?:airbnb\.[a-z]{2,}(?:\.[a-z]{2,})?|abnb\.me)$/i
const INSTAGRAM_HOST_RE = /^(?:[a-z0-9-]+\.)*(?:instagram\.com|instagr\.am)$/i

const BRAND_METADATA: Record<LinkBrandId, LinkBrandInfo> = {
  airbnb: {
    id: 'airbnb',
    name: 'Airbnb',
    accentColor: '#FF5A5F'
  },
  instagram: {
    id: 'instagram',
    name: 'Instagram',
    accentColor: '#E1306C'
  }
}

/**
 * Detects whether a URL belongs to a supported brand (Airbnb or Instagram).
 * Accepts full URLs or bare domains (e.g. "airbnb.es/rooms/123", "instagram.com/user").
 */
export function detectLinkBrand(rawUrl: string | null | undefined): LinkBrandInfo | null {
  if (!rawUrl) return null
  const trimmed = rawUrl.trim()
  if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('mailto:')) return null

  let hostname = ''
  try {
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
    hostname = new URL(withProtocol).hostname.toLowerCase()
  } catch {
    return null
  }

  if (!hostname) return null
  if (AIRBNB_HOST_RE.test(hostname)) return BRAND_METADATA.airbnb
  if (INSTAGRAM_HOST_RE.test(hostname)) return BRAND_METADATA.instagram
  return null
}

interface LinkBrandLogoProps {
  brand: LinkBrandId
  size?: number | string
  className?: string
  style?: React.CSSProperties
  title?: string
}

export const LinkBrandLogo: React.FC<LinkBrandLogoProps> = ({
  brand,
  size = 16,
  className = '',
  style,
  title
}) => {
  const uid = useId().replace(/:/g, '')
  const resolvedSize = typeof size === 'number' ? `${size}px` : size
  const svgStyle: React.CSSProperties = {
    width: resolvedSize,
    height: resolvedSize,
    ...style
  }

  if (brand === 'airbnb') {
    return (
      <svg
        width={typeof size === 'number' ? size : undefined}
        height={typeof size === 'number' ? size : undefined}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`inline-block shrink-0 ${className}`}
        style={svgStyle}
        aria-label={title || 'Airbnb'}
        role="img"
      >
        <rect width="24" height="24" rx="6" fill="#FF5A5F" />
        <path
          d="M12 16.95C10.05 19.25 6.8 19.4 5.7 17.45C4.85 15.9 5.4 13.5 6.85 10.95C8.2 8.55 9.95 5.85 10.9 4.85C11.5 4.2 12.5 4.2 13.1 4.85C14.05 5.85 15.8 8.55 17.15 10.95C18.6 13.5 19.15 15.9 18.3 17.45C17.2 19.4 13.95 19.25 12 16.95Z"
          stroke="#FFFFFF"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M12 16.95C10.45 15.2 10 13.7 10.3 12.6C10.55 11.75 11.2 11.25 12 11.25C12.8 11.25 13.45 11.75 13.7 12.6C14 13.7 13.55 15.2 12 16.95Z"
          stroke="#FFFFFF"
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    )
  }

  const gradId = `ig-grad-${uid}`
  const grad2Id = `ig-grad2-${uid}`

  return (
    <svg
      width={typeof size === 'number' ? size : undefined}
      height={typeof size === 'number' ? size : undefined}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`inline-block shrink-0 ${className}`}
      style={svgStyle}
      aria-label={title || 'Instagram'}
      role="img"
    >
      <defs>
        <radialGradient id={gradId} cx="30%" cy="107%" r="150%">
          <stop offset="0%" stopColor="#FDF497" />
          <stop offset="5%" stopColor="#FDF497" />
          <stop offset="45%" stopColor="#FD5949" />
          <stop offset="60%" stopColor="#D6249F" />
          <stop offset="90%" stopColor="#285AEB" />
        </radialGradient>
        <linearGradient id={grad2Id} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#405DE6" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#FCAF45" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="24" height="24" rx="6" fill={`url(#${gradId})`} />
      <rect width="24" height="24" rx="6" fill={`url(#${grad2Id})`} />
      <rect
        x="4.8"
        y="4.8"
        width="14.4"
        height="14.4"
        rx="4"
        stroke="#FFFFFF"
        strokeWidth="1.75"
      />
      <circle cx="12" cy="12" r="3.2" stroke="#FFFFFF" strokeWidth="1.75" />
      <circle cx="16.1" cy="7.9" r="1" fill="#FFFFFF" />
    </svg>
  )
}
