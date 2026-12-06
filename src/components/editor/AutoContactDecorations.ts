import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { toWhatsAppUrl } from '../../lib/linkBrands'

const autoContactKey = new PluginKey('autoContactDecorations')

const EMAIL_RE = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g

// Matches international phone numbers (+53 5 123 4567, +1 (305) 555-0199),
// parenthesized area codes ((305) 555-0199), and grouped 8-10 digit mobiles (5234-5678, 555-123-4567).
const PHONE_RE =
  /(?<![A-Za-z0-9$€£#/.])(?:\+\d{1,3}[\s.-]?(?:\(\d{1,4}\)[\s.-]?)?(?:\d[\s.-]?){6,12}\d|\(\d{2,4}\)[\s.-]?\d{3,4}[\s.-]?\d{3,4}|\d{3,4}[\s-]\d{3,4}(?:[\s-]\d{2,4})?)(?![A-Za-z0-9/])/g

const ISO_DATE_RE = /^(?:\d{4}-\d{2}-\d{2}|\d{2}-\d{2}-\d{4})$/

function isValidPhoneMatch(raw: string): boolean {
  const trimmed = raw.trim()
  if (ISO_DATE_RE.test(trimmed)) return false
  const digits = trimmed.replace(/\D/g, '')
  if (digits.length < 8 || digits.length > 15) return false
  // Avoid matching plain years/ranges like "2024 - 2026"
  if (/^\d{4}\s*-\s*\d{4}$/.test(trimmed)) return false
  return true
}

function buildContactDecorations(doc: ProseMirrorNode): DecorationSet {
  const decorations: Decoration[] = []

  doc.descendants((node, pos) => {
    if (node.type.name === 'codeBlock') return false
    if (!node.isText || !node.text) return

    // Skip text that is already a link or inline code
    if (node.marks.some((m) => m.type.name === 'link' || m.type.name === 'code')) {
      return
    }

    const text = node.text
    const occupied: Array<[number, number]> = []

    // 1. Plain-text emails
    EMAIL_RE.lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = EMAIL_RE.exec(text)) !== null) {
      const start = match.index
      const end = start + match[0].length
      occupied.push([start, end])
      decorations.push(
        Decoration.inline(pos + start, pos + end, {
          class: 'sn-contact-pill sn-contact-email',
          'data-contact-href': `mailto:${match[0]}`,
          title: `Enviar correo a ${match[0]}`
        })
      )
    }

    // 2. Plain-text cell / phone numbers -> WhatsApp pill
    PHONE_RE.lastIndex = 0
    while ((match = PHONE_RE.exec(text)) !== null) {
      const start = match.index
      const end = start + match[0].length
      if (occupied.some(([a, b]) => start < b && end > a)) continue
      if (!isValidPhoneMatch(match[0])) continue
      const waUrl = toWhatsAppUrl(match[0])
      if (!waUrl) continue

      decorations.push(
        Decoration.inline(pos + start, pos + end, {
          class: 'sn-contact-pill sn-contact-phone',
          'data-contact-href': waUrl,
          title: `Abrir ${match[0].trim()} en WhatsApp`
        })
      )
    }
  })

  return DecorationSet.create(doc, decorations)
}

export const AutoContactDecorations = Extension.create({
  name: 'autoContactDecorations',

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: autoContactKey,
        state: {
          init(_, { doc }) {
            return buildContactDecorations(doc)
          },
          apply(tr, oldSet) {
            if (!tr.docChanged) return oldSet
            return buildContactDecorations(tr.doc)
          }
        },
        props: {
          decorations(state) {
            return autoContactKey.getState(state)
          }
        }
      })
    ]
  }
})
