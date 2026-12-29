import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

/**
 * Entrar con username y contraseña sin revelar el email.
 *
 * Antes el cliente pedía el email con `get_email_by_username` y después entraba:
 * cualquiera, sin sesión, podía sacar el email de cualquier username. Acá el
 * email nunca sale del servidor, y "no existe" y "contraseña mal" responden lo
 * mismo.
 *
 * Deploy: supabase functions deploy login-with-username --no-verify-jwt
 * (el que la llama todavía no tiene sesión).
 */

const URL = Deno.env.get('SUPABASE_URL')!
const options = { auth: { persistSession: false, autoRefreshToken: false } }
const admin = createClient(URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, options)

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

async function emailOf(username: string): Promise<string | null> {
  // Sin distinguir mayúsculas. `_` es válido en un username y comodín en LIKE.
  const pattern = username.replace(/[\\%_]/g, '\\$&')
  const { data, error } = await admin.from('users').select('id, username').ilike('username', pattern).limit(5)
  if (error) throw error
  const user = data.find(u => u.username === username) ?? (data.length === 1 ? data[0] : null)
  if (!user) return null

  // El de Auth y no el de `users`, que cada uno puede editar en su fila.
  const { data: account, error: accountError } = await admin.auth.admin.getUserById(user.id)
  if (accountError) throw accountError
  return account.user.email ?? null
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

  const { username, password } = await req.json().catch(() => ({}))
  if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
    return reply(400, { error: 'invalid_credentials' })
  }

  try {
    const email = await emailOf(username.trim())
    if (!email) return reply(400, { error: 'invalid_credentials' })

    // Un cliente por pedido: la sesión queda en memoria y no se puede mezclar.
    const anon = createClient(URL, Deno.env.get('SUPABASE_ANON_KEY')!, options)
    const { data, error } = await anon.auth.signInWithPassword({ email, password })
    if (error?.status === 429) return reply(429, { error: 'rate_limited' })
    if (error && (error.status ?? 500) >= 500) throw error
    if (error || !data.session) return reply(400, { error: 'invalid_credentials' })

    const { access_token, refresh_token } = data.session
    return reply(200, { access_token, refresh_token })
  } catch (err) {
    console.error('login-with-username', err)
    return reply(500, { error: 'server_error' })
  }
})
