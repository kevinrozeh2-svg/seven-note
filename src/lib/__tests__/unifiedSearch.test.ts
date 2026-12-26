import { describe, it, expect } from 'vitest'
import { searchLocalUnified } from '../unifiedSearch'
import type { WorkspaceItem, CalendarEventItem } from '../../db'
import type { MarketingCampaign } from '../marketingCampaigns'
import type { AgentArtifact } from '../agentHub'

const mockWorkspaces: WorkspaceItem[] = [
  {
    id: 'w1',
    parentId: null,
    title: 'Playbook Vía A Miramar',
    icon: '📄',
    viewMode: 'doc',
    docContent: '<p>Checklist de energía solar 24h y cisterna para villas en Miramar.</p>',
    createdAt: 1000,
    updatedAt: 2000,
    isFavorite: false,
    isDeleted: false,
    syncStatus: 'synced',
    tags: ['airbnb', 'miramar']
  },
  {
    id: 'w-del',
    parentId: null,
    title: 'Miramar borrado',
    icon: '📄',
    viewMode: 'doc',
    docContent: '<p>No debe aparecer</p>',
    createdAt: 1000,
    updatedAt: 2000,
    isFavorite: false,
    isDeleted: true,
    syncStatus: 'synced'
  }
]

const mockCampaigns: MarketingCampaign[] = [
  {
    id: 'camp-1',
    title: 'Lanzamiento Estudio Seven',
    subtitle: 'Campaña Q4',
    status: 'active',
    ownerScope: 'internal',
    clientName: 'Estudio Seven',
    accountHandle: '@estudio_seven',
    websiteUrl: 'https://www.sevenestudio.com',
    durationLabel: '3 meses',
    channels: ['instagram'],
    ownerName: 'Marcos',
    startDate: '2026-12-01',
    endDate: '2027-02-28',
    objective: 'Captar propietarios de villas premium con energía solar en La Habana',
    audience: 'Dueños de propiedades Airbnb',
    enemySummary: 'Anuncios sin estrategia',
    enemyPoints: [],
    conceptQuote: 'Tu propiedad como negocio real',
    conceptDescription: '',
    keyMessages: [],
    feeds: [],
    visualIdentity: '',
    verbalIdentity: '',
    actions: { preparation: [], weeklyExecution: [], publishingRules: '', conversionFollowUp: [] },
    deliverables: [],
    expectations: { marketing: '', strategy: '', sales: '' },
    measurement: [],
    learnings: '',
    customBlocks: [],
    linkedWorkspaceIds: [],
    createdAt: 1000,
    updatedAt: 3000,
    createdBy: 'Marcos'
  }
]

const mockArtifacts: AgentArtifact[] = [
  {
    id: 'art-1',
    kind: 'skill',
    title: 'Auditoría Solar Airbnb',
    slug: 'auditoria-solar-airbnb',
    summary: 'Verifica respaldo eléctrico e inversor en anuncios de Cuba',
    content: '# Skill de auditoría solar',
    category: 'Operaciones',
    tags: ['airbnb', 'solar'],
    agentName: 'Juana',
    version: '1.0.0',
    visibility: 'public',
    createdAt: 1000,
    updatedAt: 2500,
    createdBy: 'Kevin'
  }
]

const mockCalendar: CalendarEventItem[] = [
  {
    id: 'ev-1',
    title: 'Visita técnica energía solar Vedado',
    description: 'Revisar inversor y baterías',
    location: 'Vedado',
    startIso: '2026-12-27T10:00:00',
    endIso: '2026-12-27T11:00:00',
    isAllDay: false,
    category: 'airbnb',
    color: '#FF5A5F',
    createdAt: 1000,
    updatedAt: 2600,
    syncStatus: 'synced'
  }
]

describe('unifiedSearch (local cross-module)', () => {
  it('searches across documents, campaigns, agent hub, Airbnb, ONEI, and calendar ignoring accents and deleted items', () => {
    const hits = searchLocalUnified('energia solar', {
      workspaces: mockWorkspaces,
      canvasNodes: [],
      campaigns: mockCampaigns,
      artifacts: mockArtifacts,
      calendarEvents: mockCalendar
    })

    const types = new Set(hits.map((h) => h.sourceType))
    expect(types.has('document')).toBe(true)
    expect(types.has('campaign')).toBe(true)
    expect(types.has('agent_artifact')).toBe(true)
    expect(types.has('calendar')).toBe(true)
    expect(hits.some((h) => h.sourceId === 'w-del')).toBe(false)
  })

  it('respects sourceTypes filter', () => {
    const onlyCampaigns = searchLocalUnified(
      'solar',
      {
        workspaces: mockWorkspaces,
        campaigns: mockCampaigns,
        artifacts: mockArtifacts,
        calendarEvents: mockCalendar
      },
      { sourceTypes: ['campaign'] }
    )
    expect(onlyCampaigns.length).toBe(1)
    expect(onlyCampaigns[0].sourceType).toBe('campaign')
  })
})
