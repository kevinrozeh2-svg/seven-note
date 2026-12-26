import crypto from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import {
  getActiveEmbeddingProvider,
  hybridSearchBrain,
  reindexKnowledgeBase,
  type KnowledgeSourceType
} from './_lib/semanticBrain.js'

function getEnv(name: string): string {
  return (process.env[name] || '').trim()
}

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

function extractBearer(req: any): string {
  const auth = req.headers?.authorization || req.headers?.Authorization
  if (typeof auth === 'string') {
    const m = auth.match(/^Bearer\s+(.+)$/i)
    if (m?.[1]) return m[1].trim()
  }
  const apiKey = req.headers?.['x-api-key'] || req.headers?.['X-Api-Key']
  if (typeof apiKey === 'string') return apiKey.trim()
  return ''
}

function getSupabaseAdmin() {
  const url = getEnv('SUPABASE_URL') || getEnv('VITE_SUPABASE_URL')
  const key = getEnv('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !key) {
    throw new Error('Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en el servidor.')
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false }
  })
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')

  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    res.status(405).json({ ok: false, error: 'Method Not Allowed' })
    return
  }

  try {
    const supabase = getSupabaseAdmin()
    const token = extractBearer(req)
    const mcpKey = getEnv('SEVEN_NOTE_MCP_API_KEY')

    let authorized = false
    let isAdmin = false

    if (token && mcpKey && constantTimeEquals(token, mcpKey)) {
      authorized = true
      isAdmin = true
    } else if (token) {
      const { data: userData, error: authErr } = await supabase.auth.getUser(token)
      if (!authErr && userData?.user?.id) {
        const { data: profile } = await supabase
          .from('user_profiles')
          .select('role, status')
          .eq('id', userData.user.id)
          .maybeSingle()
        if (profile?.status === 'active') {
          authorized = true
          isAdmin = profile.role === 'admin'
        }
      }
    }

    if (!authorized) {
      res.status(401).json({ ok: false, error: 'No autorizado para usar Cerebro Seven.' })
      return
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
    const action = String(body.action || 'search')

    if (action === 'status') {
      const { count: totalChunks, error: cErr } = await supabase
        .from('seven_knowledge_chunks')
        .select('id', { count: 'exact', head: true })
      const { count: embeddedChunks } = await supabase
        .from('seven_knowledge_chunks')
        .select('id', { count: 'exact', head: true })
        .not('embedding', 'is', null)

      res.status(200).json({
        ok: true,
        tableReady: !cErr,
        totalChunks: totalChunks || 0,
        embeddedChunks: embeddedChunks || 0,
        provider: getActiveEmbeddingProvider()
      })
      return
    }

    if (action === 'reindex') {
      if (!isAdmin) {
        res.status(403).json({ ok: false, error: 'Solo los administradores pueden reindexar Cerebro Seven.' })
        return
      }
      const result = await reindexKnowledgeBase(supabase, {
        includePrivate: false,
        maxEmbeddingsPerRun: typeof body.maxEmbeddings === 'number' ? body.maxEmbeddings : 60
      })
      res.status(200).json(result)
      return
    }

    const query = typeof body.query === 'string' ? body.query.trim() : ''
    if (!query) {
      res.status(400).json({ ok: false, error: 'Falta el parámetro query.' })
      return
    }

    const validTypes: KnowledgeSourceType[] = [
      'document',
      'canvas',
      'campaign',
      'agent_artifact',
      'airbnb_market',
      'onei'
    ]
    const sourceTypes = Array.isArray(body.sourceTypes)
      ? body.sourceTypes.filter((t: any): t is KnowledgeSourceType => validTypes.includes(t))
      : undefined

    const searchRes = await hybridSearchBrain(supabase, {
      query,
      sourceTypes,
      spaceId: typeof body.spaceId === 'string' && body.spaceId.trim() ? body.spaceId.trim() : undefined,
      includePrivate: false,
      limit: typeof body.limit === 'number' ? body.limit : 12
    })

    res.status(200).json({ ok: true, ...searchRes })
  } catch (err: any) {
    console.error('[semantic-search] error:', err)
    res.status(500).json({
      ok: false,
      error: err?.message || 'Error interno en Cerebro Seven.'
    })
  }
}
