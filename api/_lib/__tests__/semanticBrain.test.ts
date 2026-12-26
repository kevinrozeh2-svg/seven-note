import { describe, it, expect } from 'vitest'
import {
  chunkTextForEmbedding,
  stripHtmlToText,
  formatPgVector,
  buildCampaignSearchableText,
  buildAirbnbStudyChunks
} from '../semanticBrain'
import {
  markdownToHtml,
  htmlToMarkdown,
  computeVersionHash,
  computeSimpleLineDiff
} from '../mcpMarkdown'

describe('semanticBrain helpers', () => {
  it('splits long text into overlapping chunks preserving content', () => {
    const longText = Array.from({ length: 30 }, (_, i) => `Párrafo ${i + 1}: contenido estratégico de Estudio Seven sobre Airbnb Cuba y optimización de precios.`).join('\n\n')
    const chunks = chunkTextForEmbedding(longText, 500, 80)
    expect(chunks.length).toBeGreaterThan(2)
    expect(chunks[0]).toContain('Párrafo 1')
    expect(chunks[chunks.length - 1]).toContain('Párrafo 30')
  })

  it('strips TipTap HTML and JSON cleanly', () => {
    expect(stripHtmlToText('<h1>Título</h1><p>Hola &amp; <strong>mundo</strong></p>')).toBe('Título\nHola & mundo')
    const tiptapJson = JSON.stringify({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Texto desde JSON' }] }]
    })
    expect(stripHtmlToText(tiptapJson)).toBe('Texto desde JSON')
  })

  it('formats pgvector strings safely', () => {
    expect(formatPgVector([0.12345678, -0.5, 1])).toBe('[0.123457,-0.5,1]')
    expect(formatPgVector(null)).toBeNull()
  })

  it('builds searchable text for campaigns and chunks for Airbnb & ONEI studies', () => {
    const campText = buildCampaignSearchableText({
      title: 'Campaña Verano',
      clientName: 'Estudio Seven',
      objective: 'Escalar reservas directas'
    })
    expect(campText).toContain('Campaña Verano')
    expect(campText).toContain('Escalar reservas directas')

    const chunks = buildAirbnbStudyChunks(
      'cuba-airdna-2026',
      {
        title: 'Estudio Cuba',
        executiveSummary: ['Varadero lidera ingresos anuales'],
        markets: [{ id: 'habana', name: 'La Habana', score: 84, annualRevenue: 8228, adrLabel: '$47', priority: 'P1', leadsActive: 30 }],
        submarkets: [{ id: 'vedado', marketId: 'habana', name: 'Vedado', targetAdrRange: '$65-$150', propertyTypes: 'Aptos', bookingDynamics: 'Estable' }]
      },
      123456
    )
    expect(chunks.length).toBe(2)
    expect(chunks[1].title).toContain('La Habana')
    expect(chunks[1].content).toContain('Vedado')
  })
})

describe('mcpMarkdown helpers', () => {
  it('round-trips Markdown <-> HTML including headings, tasks, and html-embed widgets', () => {
    const md = [
      '# Reporte Seven',
      '',
      '- [x] Revisar AirDNA',
      '- [ ] Contactar leads',
      '',
      '```html-embed title="KPIs" height="320"',
      '<div>Hola</div>',
      '```'
    ].join('\n')
    const html = markdownToHtml(md)
    expect(html).toContain('<h1>Reporte Seven</h1>')
    expect(html).toContain('data-type="taskItem"')
    expect(html).toContain('data-type="html-embed"')

    const back = htmlToMarkdown(html)
    expect(back).toContain('# Reporte Seven')
    expect(back).toContain('- [x] Revisar AirDNA')
    expect(back).toContain('```html-embed title="KPIs" height="320"')
  })

  it('computes deterministic version hashes and simple line diffs', () => {
    const h1 = computeVersionHash({ title: 'A', doc_content: '<p>1</p>', tags: ['b', 'a'] })
    const h2 = computeVersionHash({ title: 'A', doc_content: '<p>1</p>', tags: ['a', 'b'] })
    expect(h1).toBe(h2)

    const diff = computeSimpleLineDiff('uno\ndos', 'uno\ntres')
    expect(diff.removed_lines).toBe(1)
    expect(diff.added_lines).toBe(1)
  })
})
