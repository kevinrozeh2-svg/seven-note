import { describe, it, expect } from 'vitest'
import { escapeHtml, toSafeExternalUrl } from '../securityUtils'

describe('securityUtils', () => {
  it('escapes dangerous HTML characters', () => {
    expect(escapeHtml(`<script>alert("x") & 'y'</script>`)).toBe(
      '&lt;script&gt;alert(&quot;x&quot;) &amp; &#39;y&#39;&lt;/script&gt;'
    )
  })

  it('allows valid http/https and optional mailto links', () => {
    expect(toSafeExternalUrl('https://sevenestudio.com/hola')).toBe('https://sevenestudio.com/hola')
    expect(toSafeExternalUrl('sevenestudio.com', { defaultHttps: true })).toBe('https://sevenestudio.com/')
    expect(toSafeExternalUrl('mailto:hola@seven.com', { allowMailto: true })).toBe('mailto:hola@seven.com')
    expect(toSafeExternalUrl('mailto:hola@seven.com')).toBeNull()
  })

  it('blocks javascript:, data:, vbscript:, file:, and control-character smuggling', () => {
    expect(toSafeExternalUrl('javascript:alert(1)')).toBeNull()
    expect(toSafeExternalUrl('java\tscript:alert(1)')).toBeNull()
    expect(toSafeExternalUrl('data:text/html,<script>alert(1)</script>')).toBeNull()
    expect(toSafeExternalUrl('vbscript:msgbox(1)')).toBeNull()
    expect(toSafeExternalUrl('file:///C:/Windows/win.ini')).toBeNull()
  })
})
