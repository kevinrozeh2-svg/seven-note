import crypto from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import {
  fetchAndExtractOneiTamiTur,
  ONEI_STUDY_ID,
} from './_lib/oneiTamiTurExtractor.js'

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
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export default async function handler(req: any, res: any) {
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
    let defaultActor = 'Bot ONEI'

    if (token && mcpKey && constantTimeEquals(token, mcpKey)) {
      authorized = true
      defaultActor = 'AI Bot (API)'
    } else if (token) {
      const { data: userData, error: authErr } = await supabase.auth.getUser(token)
      if (!authErr && userData?.user?.id) {
        const { data: profile } = await supabase
          .from('user_profiles')
          .select('full_name, status')
          .eq('id', userData.user.id)
          .maybeSingle()
        if (profile?.status === 'active') {
          authorized = true
          defaultActor = profile.full_name || userData.user.email || 'Equipo'
        }
      }
    }

    if (!authorized) {
      res.status(401).json({ ok: false, error: 'No autorizado para sincronizar ONEI TAMI TUR.' })
      return
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
    const syncedBy =
      typeof body.syncedBy === 'string' && body.syncedBy.trim()
        ? body.syncedBy.trim()
        : defaultActor

    const { data: existingRow } = await supabase
      .from('airbnb_market_studies')
      .select('payload')
      .eq('id', ONEI_STUDY_ID)
      .maybeSingle()

    const existingInsights = Array.isArray(existingRow?.payload?.botInsights)
      ? existingRow.payload.botInsights
      : undefined

    const extracted = await fetchAndExtractOneiTamiTur({
      syncedBy,
      existingBotInsights: existingInsights,
    })

    const { error: upsertErr } = await supabase.from('airbnb_market_studies').upsert(
      {
        id: ONEI_STUDY_ID,
        payload: extracted,
        updated_at: new Date(extracted.syncedAt).toISOString(),
      },
      { onConflict: 'id' }
    )

    if (upsertErr) {
      res.status(500).json({ ok: false, error: upsertErr.message })
      return
    }

    res.status(200).json({
      ok: true,
      edition: extracted.edition,
      periodLabel: extracted.periodLabel,
      data: extracted,
    })
  } catch (err: any) {
    res.status(500).json({
      ok: false,
      error: err?.message || 'Error al sincronizar el tablero ONEI TAMI TUR.',
    })
  }
}
