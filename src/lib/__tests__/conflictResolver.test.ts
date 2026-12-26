import { describe, it, expect } from 'vitest'
import {
  detectWorkspaceConflict,
  computeReadableConflictDiff,
  mergeConflictingHtml
} from '../conflictResolver'

describe('conflictResolver', () => {
  it('detects conflict when local note has pending edits and remote/bot changed after last sync', () => {
    const conflict = detectWorkspaceConflict({
      local: {
        id: 'ws-1',
        title: 'Plan Q4',
        docContent: '<p>Versión editada por Kevin</p>',
        updatedAt: 2000,
        lastSyncedUpdatedAt: 1000,
        syncStatus: 'pending'
      },
      remote: {
        title: 'Plan Q4',
        docContent: '<p>Versión actualizada por Juana Bot</p>',
        updatedAt: 1500,
        authorName: 'Juana',
        isBot: true
      }
    })
    expect(conflict).toBe(true)
  })

  it('does not trigger false conflict when local is synced or content is identical', () => {
    expect(
      detectWorkspaceConflict({
        local: {
          id: 'ws-1',
          title: 'Plan Q4',
          docContent: '<p>Igual</p>',
          updatedAt: 2000,
          lastSyncedUpdatedAt: 1000,
          syncStatus: 'synced'
        },
        remote: {
          title: 'Plan Q4',
          docContent: '<p>Diferente</p>',
          updatedAt: 2500,
          authorName: 'Bot',
          isBot: true
        }
      })
    ).toBe(false)

    expect(
      detectWorkspaceConflict({
        local: {
          id: 'ws-1',
          title: 'Plan Q4',
          docContent: '<p>Mismo contenido</p>',
          updatedAt: 2000,
          lastSyncedUpdatedAt: 1000,
          syncStatus: 'pending'
        },
        remote: {
          title: 'Plan Q4',
          docContent: '  <p>Mismo contenido</p>  ',
          updatedAt: 1800,
          authorName: 'Bot',
          isBot: true
        }
      })
    ).toBe(false)
  })

  it('computes readable diff lines between local and remote HTML', () => {
    const diff = computeReadableConflictDiff(
      '<p>Línea común</p><p>Solo local</p>',
      '<p>Línea común</p><p>Solo bot</p>'
    )
    expect(diff.some((d) => d.kind === 'same' && d.text === 'Línea común')).toBe(true)
    expect(diff.some((d) => d.kind === 'local' && d.text === 'Solo local')).toBe(true)
    expect(diff.some((d) => d.kind === 'remote' && d.text === 'Solo bot')).toBe(true)
  })

  it('merges conflicting HTML without losing either side', () => {
    const merged = mergeConflictingHtml(
      '<p>Contenido humano</p>',
      '<p>Contenido bot</p>',
      'Juana'
    )
    expect(merged).toContain('Contenido humano')
    expect(merged).toContain('Contenido bot')
    expect(merged).toContain('Juana')
  })
})
