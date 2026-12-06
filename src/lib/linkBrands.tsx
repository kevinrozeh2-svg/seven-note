import React from 'react'

export type LinkBrandId =
  | 'airbnb'
  | 'instagram'
  | 'whatsapp'
  | 'tiktok'
  | 'youtube'
  | 'facebook'
  | 'x'
  | 'linkedin'
  | 'telegram'
  | 'pinterest'
  | 'threads'
  | 'spotify'
  | 'discord'
  | 'github'
  | 'figma'
  | 'booking'
  | 'email'

export interface LinkBrandInfo {
  id: LinkBrandId
  name: string
  accentColor: string
  emojiToken: string
  keywords: string[]
}

interface LinkBrandDefinition extends LinkBrandInfo {
  hostRegex: RegExp
  svg: string
}

export const LINK_BRAND_DEFINITIONS: LinkBrandDefinition[] = [
  {
    id: 'airbnb',
    name: 'Airbnb',
    accentColor: '#FF5A5F',
    emojiToken: ':airbnb:',
    keywords: ['airbnb', 'abnb', 'alojamiento', 'viaje', 'hospedaje', 'casa', 'hotel', 'renta', 'logo', 'marca'],
    hostRegex: /^(?:[a-z0-9-]+\.)*(?:airbnb\.[a-z]{2,}(?:\.[a-z]{2,})?|abnb\.me)$/i,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><rect width="24" height="24" rx="6" fill="#FF5A5F"/><path d="M12 16.95C10.05 19.25 6.8 19.4 5.7 17.45C4.85 15.9 5.4 13.5 6.85 10.95C8.2 8.55 9.95 5.85 10.9 4.85C11.5 4.2 12.5 4.2 13.1 4.85C14.05 5.85 15.8 8.55 17.15 10.95C18.6 13.5 19.15 15.9 18.3 17.45C17.2 19.4 13.95 19.25 12 16.95Z" stroke="#FFFFFF" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 16.95C10.45 15.2 10 13.7 10.3 12.6C10.55 11.75 11.2 11.25 12 11.25C12.8 11.25 13.45 11.75 13.7 12.6C14 13.7 13.55 15.2 12 16.95Z" stroke="#FFFFFF" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/></svg>`
  },
  {
    id: 'instagram',
    name: 'Instagram',
    accentColor: '#E1306C',
    emojiToken: ':instagram:',
    keywords: ['instagram', 'ig', 'insta', 'social', 'red', 'fotos', 'reels', 'stories', 'perfil', 'logo', 'marca'],
    hostRegex: /^(?:[a-z0-9-]+\.)*(?:instagram\.com|instagr\.am)$/i,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><defs><radialGradient id="ig" cx="30%" cy="107%" r="150%"><stop offset="0%" stop-color="#FDF497"/><stop offset="5%" stop-color="#FDF497"/><stop offset="45%" stop-color="#FD5949"/><stop offset="60%" stop-color="#D6249F"/><stop offset="90%" stop-color="#285AEB"/></radialGradient></defs><rect width="24" height="24" rx="6" fill="url(#ig)"/><rect x="4.8" y="4.8" width="14.4" height="14.4" rx="4" stroke="#FFFFFF" stroke-width="1.75"/><circle cx="12" cy="12" r="3.2" stroke="#FFFFFF" stroke-width="1.75"/><circle cx="16.1" cy="7.9" r="1" fill="#FFFFFF"/></svg>`
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    accentColor: '#25D366',
    emojiToken: ':whatsapp:',
    keywords: ['whatsapp', 'wa', 'chat', 'mensaje', 'mensajeria', 'telefono', 'contacto', 'social', 'red', 'logo', 'marca'],
    hostRegex: /^(?:[a-z0-9-]+\.)*(?:whatsapp\.com|wa\.me)$/i,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><rect width="24" height="24" rx="6" fill="#25D366"/><path d="M12.05 5.2C8.32 5.2 5.3 8.17 5.3 11.83C5.3 13.08 5.65 14.25 6.26 15.25L5.2 19L9.08 17.98C10.02 18.48 11.01 18.74 12.05 18.74C15.78 18.74 18.8 15.77 18.8 12.11C18.8 8.3 15.78 5.2 12.05 5.2Z" stroke="#FFFFFF" stroke-width="1.7" stroke-linejoin="round"/><path d="M9.6 9.35C9.4 8.95 9.2 8.95 8.95 8.95C8.75 8.95 8.45 9.05 8.2 9.3C7.95 9.55 7.6 10.1 7.6 10.95C7.6 11.8 8.2 12.65 8.3 12.8C8.4 12.95 9.55 14.75 11.35 15.45C12.85 16.05 13.3 15.95 13.7 15.9C14.1 15.85 14.95 15.4 15.15 14.9C15.35 14.4 15.35 13.95 15.25 13.85C15.15 13.75 14.95 13.65 14.65 13.5C14.35 13.35 13.45 12.9 13.25 12.85C13.05 12.75 12.9 12.75 12.75 12.95C12.6 13.15 12.2 13.65 12.05 13.8C11.9 13.95 11.75 13.95 11.5 13.85C11.2 13.7 10.45 13.45 9.85 12.6C9.45 12.05 9.25 11.55 9.2 11.35C9.1 11.15 9.2 11.05 9.35 10.9C9.45 10.8 9.6 10.6 9.7 10.45C9.8 10.3 9.85 10.15 9.8 10C9.75 9.85 9.65 9.45 9.6 9.35Z" fill="#FFFFFF"/></svg>`
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    accentColor: '#111111',
    emojiToken: ':tiktok:',
    keywords: ['tiktok', 'video', 'shorts', 'musica', 'social', 'red', 'viral', 'reels', 'logo', 'marca'],
    hostRegex: /^(?:[a-z0-9-]+\.)*tiktok\.com$/i,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><rect width="24" height="24" rx="6" fill="#111111"/><path d="M13.6 5.2V14.3C13.6 16.05 12.15 17.5 10.35 17.5C8.6 17.5 7.2 16.1 7.2 14.35C7.2 12.65 8.55 11.3 10.2 11.2V13.4C9.7 13.5 9.35 13.9 9.35 14.35C9.35 14.95 9.8 15.4 10.4 15.4C11 15.4 11.45 14.95 11.45 14.3V5.2H13.6ZM13.6 5.2C14.05 7.1 15.55 8.45 17.4 8.6V10.75C15.9 10.65 14.6 10.05 13.6 9.15" fill="#25F4EE" transform="translate(-0.7 -0.6)"/><path d="M13.6 5.2V14.3C13.6 16.05 12.15 17.5 10.35 17.5C8.6 17.5 7.2 16.1 7.2 14.35C7.2 12.65 8.55 11.3 10.2 11.2V13.4C9.7 13.5 9.35 13.9 9.35 14.35C9.35 14.95 9.8 15.4 10.4 15.4C11 15.4 11.45 14.95 11.45 14.3V5.2H13.6ZM13.6 5.2C14.05 7.1 15.55 8.45 17.4 8.6V10.75C15.9 10.65 14.6 10.05 13.6 9.15" fill="#FE2C55" transform="translate(0.7 0.6)"/><path d="M13.6 5.2V14.3C13.6 16.05 12.15 17.5 10.35 17.5C8.6 17.5 7.2 16.1 7.2 14.35C7.2 12.65 8.55 11.3 10.2 11.2V13.4C9.7 13.5 9.35 13.9 9.35 14.35C9.35 14.95 9.8 15.4 10.4 15.4C11 15.4 11.45 14.95 11.45 14.3V5.2H13.6ZM13.6 5.2C14.05 7.1 15.55 8.45 17.4 8.6V10.75C15.9 10.65 14.6 10.05 13.6 9.15" fill="#FFFFFF"/></svg>`
  },
  {
    id: 'youtube',
    name: 'YouTube',
    accentColor: '#FF0000',
    emojiToken: ':youtube:',
    keywords: ['youtube', 'yt', 'video', 'canal', 'streaming', 'musica', 'social', 'red', 'logo', 'marca'],
    hostRegex: /^(?:[a-z0-9-]+\.)*(?:youtube\.com|youtu\.be|youtube-nocookie\.com)$/i,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><rect width="24" height="24" rx="6" fill="#FF0000"/><path d="M9.6 8.3L16.4 12L9.6 15.7V8.3Z" fill="#FFFFFF"/></svg>`
  },
  {
    id: 'facebook',
    name: 'Facebook',
    accentColor: '#1877F2',
    emojiToken: ':facebook:',
    keywords: ['facebook', 'fb', 'meta', 'social', 'red', 'pagina', 'grupo', 'logo', 'marca'],
    hostRegex: /^(?:[a-z0-9-]+\.)*(?:facebook\.com|fb\.com|fb\.me|fb\.watch)$/i,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><rect width="24" height="24" rx="6" fill="#1877F2"/><path d="M15.4 12.8L15.8 10.1H13.2V8.35C13.2 7.6 13.55 6.9 14.7 6.9H15.9V4.6C15.9 4.6 14.8 4.4 13.75 4.4C11.55 4.4 10.15 5.75 10.15 8.15V10.1H7.8V12.8H10.15V19.6H13.2V12.8H15.4Z" fill="#FFFFFF"/></svg>`
  },
  {
    id: 'x',
    name: 'X (Twitter)',
    accentColor: '#0F1419',
    emojiToken: ':x:',
    keywords: ['x', 'twitter', 'tweet', 'social', 'red', 'hilo', 'post', 'logo', 'marca'],
    hostRegex: /^(?:[a-z0-9-]+\.)*(?:x\.com|twitter\.com|t\.co)$/i,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><rect width="24" height="24" rx="6" fill="#0F1419"/><path d="M16.9 5.5H19.1L14.3 11L19.9 18.5H15.5L12.05 13.95L8.1 18.5H5.9L11.05 12.6L5.65 5.5H10.15L13.25 9.65L16.9 5.5ZM16.15 17.2H17.35L9.45 6.75H8.15L16.15 17.2Z" fill="#FFFFFF"/></svg>`
  },
  {
    id: 'linkedin',
    name: 'LinkedIn',
    accentColor: '#0A66C2',
    emojiToken: ':linkedin:',
    keywords: ['linkedin', 'trabajo', 'empleo', 'perfil', 'cv', 'negocio', 'profesional', 'social', 'red', 'logo', 'marca'],
    hostRegex: /^(?:[a-z0-9-]+\.)*(?:linkedin\.com|lnkd\.in)$/i,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><rect width="24" height="24" rx="6" fill="#0A66C2"/><rect x="5.8" y="9.6" width="2.6" height="8.6" rx="0.5" fill="#FFFFFF"/><circle cx="7.1" cy="6.8" r="1.45" fill="#FFFFFF"/><path d="M10.4 9.6H12.9V10.85C13.35 10.1 14.25 9.45 15.55 9.45C17.6 9.45 18.6 10.75 18.6 13.05V18.2H16V13.6C16 12.35 15.5 11.7 14.55 11.7C13.5 11.7 13 12.4 13 13.6V18.2H10.4V9.6Z" fill="#FFFFFF"/></svg>`
  },
  {
    id: 'telegram',
    name: 'Telegram',
    accentColor: '#26A5E4',
    emojiToken: ':telegram:',
    keywords: ['telegram', 'tg', 'chat', 'canal', 'grupo', 'mensaje', 'mensajeria', 'social', 'red', 'logo', 'marca'],
    hostRegex: /^(?:[a-z0-9-]+\.)*(?:t\.me|telegram\.me|telegram\.org)$/i,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><rect width="24" height="24" rx="6" fill="#26A5E4"/><path d="M18.1 6.75L15.85 17.35C15.68 18.1 15.22 18.28 14.58 17.92L11.15 15.4L9.5 16.98C9.32 17.16 9.16 17.32 8.8 17.32L9.05 13.82L15.45 8.05C15.72 7.8 15.38 7.66 15.02 7.9L7.12 12.88L3.72 11.82C2.98 11.58 2.96 11.08 3.88 10.72L17.15 5.62C17.78 5.38 18.32 5.76 18.1 6.75Z" fill="#FFFFFF"/></svg>`
  },
  {
    id: 'pinterest',
    name: 'Pinterest',
    accentColor: '#E60023',
    emojiToken: ':pinterest:',
    keywords: ['pinterest', 'pin', 'moodboard', 'inspiracion', 'diseño', 'fotos', 'tablero', 'social', 'red', 'logo', 'marca'],
    hostRegex: /^(?:[a-z0-9-]+\.)*(?:pinterest\.[a-z]{2,}(?:\.[a-z]{2,})?|pin\.it)$/i,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><rect width="24" height="24" rx="6" fill="#E60023"/><path d="M12.2 5.3C8.55 5.3 6.5 7.75 6.5 10.45C6.5 11.7 7.15 13.2 8.2 13.65C8.35 13.72 8.45 13.68 8.5 13.52L8.72 12.6C8.75 12.48 8.73 12.4 8.64 12.28C8.3 11.85 8.05 11.1 8.05 10.35C8.05 8.5 9.45 6.75 11.9 6.75C14 6.75 15.35 8.15 15.35 10.1C15.35 12.4 14.2 14.1 12.7 14.1C11.85 14.1 11.2 13.4 11.42 12.55C11.66 11.55 12.12 10.45 12.12 9.7C12.12 9.05 11.78 8.52 11.05 8.52C10.2 8.52 9.52 9.4 9.52 10.58C9.52 11.32 9.78 11.82 9.78 11.82L8.75 16.2C8.45 17.45 8.68 18.85 8.75 19.05C8.78 19.15 8.9 19.18 8.98 19.08C9.1 18.92 10.22 17.45 10.6 16.05L11.15 13.9C11.52 14.6 12.58 15.18 13.72 15.18C16.78 15.18 18.8 12.35 18.8 9.25C18.8 6.95 16.65 5.3 12.2 5.3Z" fill="#FFFFFF"/></svg>`
  },
  {
    id: 'threads',
    name: 'Threads',
    accentColor: '#101010',
    emojiToken: ':threads:',
    keywords: ['threads', 'meta', 'hilos', 'social', 'red', 'post', 'logo', 'marca'],
    hostRegex: /^(?:[a-z0-9-]+\.)*(?:threads\.net|threads\.com)$/i,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><rect width="24" height="24" rx="6" fill="#101010"/><path d="M15.4 11.55C15.2 9.5 13.95 8.45 12 8.45C10.5 8.45 9.35 9.15 8.9 10.15M15.4 11.55C15.5 13.5 14.3 15.1 12.15 15.1C10.45 15.1 9.4 14.2 9.4 13.05C9.4 11.8 10.6 11.05 12.35 11.05C13.65 11.05 14.7 11.3 15.4 11.55ZM15.4 11.55C16.75 12.1 17.5 13.1 17.5 14.45C17.5 16.95 15.4 18.55 12.25 18.55C8.55 18.55 6.3 16 6.3 12C6.3 8 8.6 5.45 12.3 5.45C14.75 5.45 16.6 6.55 17.45 8.4" stroke="#FFFFFF" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/></svg>`
  },
  {
    id: 'spotify',
    name: 'Spotify',
    accentColor: '#1DB954',
    emojiToken: ':spotify:',
    keywords: ['spotify', 'musica', 'podcast', 'audio', 'playlist', 'cancion', 'social', 'logo', 'marca'],
    hostRegex: /^(?:[a-z0-9-]+\.)*(?:spotify\.com|spoti\.fi)$/i,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><rect width="24" height="24" rx="6" fill="#1DB954"/><path d="M6.4 9.5C9.9 8.45 14.55 8.65 17.7 10.55" stroke="#FFFFFF" stroke-width="1.85" stroke-linecap="round"/><path d="M7.3 12.65C10.25 11.8 14.1 11.98 16.7 13.55" stroke="#FFFFFF" stroke-width="1.65" stroke-linecap="round"/><path d="M8.25 15.65C10.6 14.95 13.6 15.1 15.7 16.35" stroke="#FFFFFF" stroke-width="1.45" stroke-linecap="round"/></svg>`
  },
  {
    id: 'discord',
    name: 'Discord',
    accentColor: '#5865F2',
    emojiToken: ':discord:',
    keywords: ['discord', 'servidor', 'comunidad', 'chat', 'voz', 'gaming', 'social', 'red', 'logo', 'marca'],
    hostRegex: /^(?:[a-z0-9-]+\.)*(?:discord\.com|discord\.gg|discordapp\.com)$/i,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><rect width="24" height="24" rx="6" fill="#5865F2"/><path d="M16.95 7.45C15.95 7 14.88 6.66 13.78 6.48C13.64 6.72 13.48 7.05 13.38 7.3C12.2 7.12 11.02 7.12 9.86 7.3C9.75 7.05 9.58 6.72 9.45 6.48C8.34 6.66 7.28 7 6.28 7.46C4.28 10.42 3.74 13.32 4 16.18C5.34 17.16 6.64 17.76 7.92 18.15C8.24 17.72 8.52 17.26 8.76 16.76C8.3 16.58 7.86 16.38 7.44 16.14C7.55 16.06 7.66 15.98 7.76 15.88C10.3 17.06 13.06 17.06 15.56 15.88C15.67 15.98 15.78 16.06 15.88 16.14C15.46 16.38 15.02 16.58 14.56 16.76C14.8 17.26 15.08 17.72 15.4 18.15C16.68 17.76 17.98 17.16 19.32 16.18C19.64 12.86 18.78 10 16.95 7.45ZM9.45 14.42C8.68 14.42 8.05 13.72 8.05 12.86C8.05 12 8.66 11.3 9.45 11.3C10.24 11.3 10.86 12 10.85 12.86C10.85 13.72 10.24 14.42 9.45 14.42ZM14.55 14.42C13.78 14.42 13.15 13.72 13.15 12.86C13.15 12 13.76 11.3 14.55 11.3C15.34 11.3 15.96 12 15.95 12.86C15.95 13.72 15.34 14.42 14.55 14.42Z" fill="#FFFFFF"/></svg>`
  },
  {
    id: 'github',
    name: 'GitHub',
    accentColor: '#181717',
    emojiToken: ':github:',
    keywords: ['github', 'git', 'codigo', 'repo', 'repositorio', 'dev', 'programacion', 'logo', 'marca'],
    hostRegex: /^(?:[a-z0-9-]+\.)*(?:github\.com|git\.io)$/i,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><rect width="24" height="24" rx="6" fill="#181717"/><path fill-rule="evenodd" clip-rule="evenodd" d="M12 4.8C8.02 4.8 4.8 8.02 4.8 12C4.8 15.18 6.86 17.88 9.72 18.83C10.08 18.9 10.21 18.67 10.21 18.48C10.21 18.31 10.2 17.85 10.2 17.24C8.2 17.67 7.78 16.28 7.78 16.28C7.45 15.45 6.98 15.23 6.98 15.23C6.33 14.78 7.03 14.79 7.03 14.79C7.75 14.84 8.13 15.53 8.13 15.53C8.77 16.63 9.81 16.31 10.23 16.13C10.3 15.66 10.48 15.35 10.69 15.17C9.09 14.99 7.41 14.37 7.41 11.61C7.41 10.82 7.69 10.18 8.15 9.68C8.08 9.5 7.83 8.76 8.22 7.77C8.22 7.77 8.83 7.57 10.2 8.51C10.78 8.35 11.39 8.27 12 8.27C12.61 8.27 13.22 8.35 13.8 8.51C15.17 7.57 15.78 7.77 15.78 7.77C16.17 8.76 15.92 9.5 15.85 9.68C16.31 10.18 16.59 10.82 16.59 11.61C16.59 14.38 14.9 14.99 13.3 15.17C13.56 15.39 13.79 15.83 13.79 16.5C13.79 17.46 13.78 18.23 13.78 18.48C13.78 18.67 13.91 18.9 14.28 18.83C17.14 17.88 19.2 15.18 19.2 12C19.2 8.02 15.98 4.8 12 4.8Z" fill="#FFFFFF"/></svg>`
  },
  {
    id: 'figma',
    name: 'Figma',
    accentColor: '#A259FF',
    emojiToken: ':figma:',
    keywords: ['figma', 'diseño', 'ui', 'ux', 'prototipo', 'wireframe', 'vectores', 'logo', 'marca'],
    hostRegex: /^(?:[a-z0-9-]+\.)*figma\.com$/i,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><rect width="24" height="24" rx="6" fill="#1E1E1E"/><path d="M9.75 19.2C10.99 19.2 12 18.19 12 16.95V14.7H9.75C8.51 14.7 7.5 15.71 7.5 16.95C7.5 18.19 8.51 19.2 9.75 19.2Z" fill="#0ACF83"/><path d="M7.5 12.45C7.5 11.21 8.51 10.2 9.75 10.2H12V14.7H9.75C8.51 14.7 7.5 13.69 7.5 12.45Z" fill="#A259FF"/><path d="M7.5 7.95C7.5 6.71 8.51 5.7 9.75 5.7H12V10.2H9.75C8.51 10.2 7.5 9.19 7.5 7.95Z" fill="#F24E1E"/><path d="M12 5.7H14.25C15.49 5.7 16.5 6.71 16.5 7.95C16.5 9.19 15.49 10.2 14.25 10.2H12V5.7Z" fill="#FF7262"/><path d="M16.5 12.45C16.5 13.69 15.49 14.7 14.25 14.7C13.01 14.7 12 13.69 12 12.45C12 11.21 13.01 10.2 14.25 10.2C15.49 10.2 16.5 11.21 16.5 12.45Z" fill="#1ABCFE"/></svg>`
  },
  {
    id: 'booking',
    name: 'Booking.com',
    accentColor: '#003580',
    emojiToken: ':booking:',
    keywords: ['booking', 'hotel', 'viaje', 'alojamiento', 'reserva', 'hospedaje', 'vacaciones', 'logo', 'marca'],
    hostRegex: /^(?:[a-z0-9-]+\.)*booking\.com$/i,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><rect width="24" height="24" rx="6" fill="#003580"/><path d="M7.2 6.4H12.3C14.35 6.4 15.65 7.42 15.65 9.08C15.65 10.2 15 11.08 13.95 11.45C15.25 11.78 16.1 12.82 16.1 14.22C16.1 16.22 14.55 17.5 12.1 17.5H7.2V6.4ZM9.75 10.75H11.85C12.7 10.75 13.2 10.3 13.2 9.52C13.2 8.78 12.7 8.35 11.85 8.35H9.75V10.75ZM9.75 15.5H12.05C13.05 15.5 13.62 15 13.62 14.1C13.62 13.2 13.05 12.72 12.05 12.72H9.75V15.5Z" fill="#FFFFFF"/><circle cx="17.85" cy="16.25" r="1.25" fill="#00AEEF"/></svg>`
  },
  {
    id: 'email',
    name: 'Correo',
    accentColor: '#2563EB',
    emojiToken: ':email:',
    keywords: ['correo', 'email', 'mail', 'gmail', 'outlook', 'carta', 'mensaje', 'contacto', 'buzon', 'inbox'],
    hostRegex: /^(?:mail\.google\.com|outlook\.(?:live|office|office365)\.com|mail\.yahoo\.com|mail\.proton\.me)$/i,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><defs><linearGradient id="mail" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#38BDF8"/><stop offset="100%" stop-color="#2563EB"/></linearGradient></defs><rect width="24" height="24" rx="6" fill="url(#mail)"/><rect x="4.75" y="6.75" width="14.5" height="10.5" rx="2.2" stroke="#FFFFFF" stroke-width="1.75"/><path d="M5.5 8L12 12.75L18.5 8" stroke="#FFFFFF" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg>`
  }
]

const BRAND_BY_ID: Record<LinkBrandId, LinkBrandDefinition> = Object.fromEntries(
  LINK_BRAND_DEFINITIONS.map((b) => [b.id, b])
) as Record<LinkBrandId, LinkBrandDefinition>

const BRAND_BY_EMOJI_TOKEN: Record<string, LinkBrandId> = Object.fromEntries(
  LINK_BRAND_DEFINITIONS.map((b) => [b.emojiToken, b.id])
)

const BRAND_DATA_URI_CACHE: Partial<Record<LinkBrandId, string>> = {}

export const CUSTOM_BRAND_EMOJI_PATTERN = `:(?:${LINK_BRAND_DEFINITIONS.map((b) => b.id).join('|')}):`

export function getCustomEmojiBrand(raw: unknown): LinkBrandId | null {
  if (typeof raw !== 'string') return null
  const clean = raw.trim().toLowerCase()
  return BRAND_BY_EMOJI_TOKEN[clean] ?? null
}

export function getBrandLogoDataUri(brand: LinkBrandId): string {
  const cached = BRAND_DATA_URI_CACHE[brand]
  if (cached) return cached
  const def = BRAND_BY_ID[brand]
  const uri = `data:image/svg+xml,${encodeURIComponent(def.svg)}`
  BRAND_DATA_URI_CACHE[brand] = uri
  return uri
}

const BARE_EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i
const BARE_PHONE_RE = /^(?:\+\d{1,3}[\s.-]?(?:\(\d{1,4}\)[\s.-]?)?(?:\d[\s.-]?){6,12}\d|\(\d{2,4}\)[\s.-]?\d{3,4}[\s.-]?\d{3,4})$/

/**
 * Extracts digits from a phone string or tel: URI and builds a wa.me link.
 */
export function toWhatsAppUrl(rawPhone: string): string | null {
  const digits = rawPhone.replace(/^tel:/i, '').replace(/\D/g, '')
  if (digits.length < 7 || digits.length > 15) return null
  return `https://wa.me/${digits}`
}

/**
 * Detects whether a URL belongs to a supported network/platform brand, email, or phone number.
 * Accepts full URLs, mailto:/tel: links, bare domains, email addresses, or phone numbers.
 */
export function detectLinkBrand(rawUrl: string | null | undefined): LinkBrandInfo | null {
  if (!rawUrl) return null
  const trimmed = rawUrl.trim()
  if (!trimmed || trimmed.startsWith('#')) return null

  if (/^mailto:/i.test(trimmed) || BARE_EMAIL_RE.test(trimmed)) {
    return BRAND_BY_ID.email
  }
  if (/^tel:/i.test(trimmed) || BARE_PHONE_RE.test(trimmed)) {
    return BRAND_BY_ID.whatsapp
  }

  let hostname = ''
  try {
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
    hostname = new URL(withProtocol).hostname.toLowerCase()
  } catch {
    return null
  }

  if (!hostname) return null
  for (const def of LINK_BRAND_DEFINITIONS) {
    if (def.hostRegex.test(hostname)) {
      return def
    }
  }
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
  const def = BRAND_BY_ID[brand]
  const resolvedSize = typeof size === 'number' ? `${size}px` : size

  return (
    <img
      src={getBrandLogoDataUri(brand)}
      alt={title || def.name}
      title={title || def.name}
      draggable={false}
      className={`inline-block shrink-0 object-contain select-none ${className}`}
      style={{
        width: resolvedSize,
        height: resolvedSize,
        ...style
      }}
    />
  )
}
