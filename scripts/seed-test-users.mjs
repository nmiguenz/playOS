// scripts/seed-test-users.mjs
// Ejecutar con: node scripts/seed-test-users.mjs
//
// PREREQUISITO: Deshabilitar confirmacion de email en Supabase:
//   Dashboard → Authentication → Settings → Email confirmations: OFF

import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))

function loadEnv() {
  try {
    const envPath = resolve(__dirname, '..', '.env.local')
    const content = readFileSync(envPath, 'utf-8')
    for (const line of content.split('\n')) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const eqIdx = trimmed.indexOf('=')
      if (eqIdx === -1) continue
      const key = trimmed.slice(0, eqIdx).trim()
      const value = trimmed.slice(eqIdx + 1).trim()
      if (!process.env[key]) process.env[key] = value
    }
  } catch {}
}

loadEnv()

const SUPABASE_URL = process.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY')
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

const TEST_USERS = [
  { email: 'org1@playos.test',     password: 'Test1234!', username: 'carlos_org',   first_name: 'Carlos',  last_name: 'Mendez',    date_of_birth: '1990-03-15', city: 'Buenos Aires', country: 'Argentina', general_position: 'midfielder' },
  { email: 'player2@playos.test',  password: 'Test1234!', username: 'lucas_gk',     first_name: 'Lucas',   last_name: 'Torres',    date_of_birth: '1995-07-22', city: 'Buenos Aires', country: 'Argentina', general_position: 'goalkeeper' },
  { email: 'player3@playos.test',  password: 'Test1234!', username: 'martin_def',   first_name: 'Martin',  last_name: 'Silva',     date_of_birth: '1992-11-08', city: 'Cordoba',      country: 'Argentina', general_position: 'defender'   },
  { email: 'player4@playos.test',  password: 'Test1234!', username: 'diego_fwd',    first_name: 'Diego',   last_name: 'Ramirez',   date_of_birth: '1998-04-30', city: 'Rosario',      country: 'Argentina', general_position: 'forward'    },
  { email: 'player5@playos.test',  password: 'Test1234!', username: 'pablo_mid',    first_name: 'Pablo',   last_name: 'Lopez',     date_of_birth: '1993-09-12', city: 'Buenos Aires', country: 'Argentina', general_position: 'midfielder' },
  { email: 'player6@playos.test',  password: 'Test1234!', username: 'javier_def',   first_name: 'Javier',  last_name: 'Gomez',     date_of_birth: '1991-01-25', city: 'Buenos Aires', country: 'Argentina', general_position: 'defender'   },
  { email: 'player7@playos.test',  password: 'Test1234!', username: 'nicolas_fwd',  first_name: 'Nicolas', last_name: 'Fernandez', date_of_birth: '1997-06-18', city: 'Mendoza',      country: 'Argentina', general_position: 'forward'    },
  { email: 'player8@playos.test',  password: 'Test1234!', username: 'andres_gk',    first_name: 'Andres',  last_name: 'Perez',     date_of_birth: '1994-12-03', city: 'Buenos Aires', country: 'Argentina', general_position: 'goalkeeper' },
  { email: 'player9@playos.test',  password: 'Test1234!', username: 'roberto_mid',  first_name: 'Roberto', last_name: 'Diaz',      date_of_birth: '1996-08-14', city: 'La Plata',     country: 'Argentina', general_position: 'midfielder' },
]

async function ensureProfile(userId, user) {
  const { data: existing } = await supabase.from('users').select('id').eq('id', userId).maybeSingle()
  if (existing) { console.log('skip (profile ok) ' + user.username); return true }

  const { error } = await supabase.from('users').insert({
    id: userId, username: user.username, first_name: user.first_name, last_name: user.last_name,
    email: user.email, date_of_birth: user.date_of_birth, city: user.city, country: user.country, general_position: user.general_position,
  })
  if (error) { console.error('profile error ' + user.username + ': ' + error.message); return false }
  console.log('profile created ' + user.username)
  return true
}

async function createUser(user) {
  // Try sign up first
  const { data: signUpData, error: signUpError } = await supabase.auth.signUp({ email: user.email, password: user.password })

  if (!signUpError) {
    const userId = signUpData.user?.id
    if (!userId) { console.error('no userId for ' + user.email); return false }
    return ensureProfile(userId, user)
  }

  // Auth user already exists — sign in to get the ID
  if (signUpError.message.includes('already registered') || signUpError.message.includes('already been registered')) {
    const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({ email: user.email, password: user.password })
    if (signInError) { console.error('sign-in error ' + user.email + ': ' + signInError.message); return false }
    const userId = signInData.user?.id
    if (!userId) { console.error('no userId after sign-in for ' + user.email); return false }
    return ensureProfile(userId, user)
  }

  console.error('auth error ' + user.email + ': ' + signUpError.message)
  return false
}

async function run() {
  console.log('PlayOS seed-test-users\n')
  let ok = 0, fail = 0
  for (const user of TEST_USERS) {
    const success = await createUser(user)
    if (success) ok++; else fail++
    await new Promise(r => setTimeout(r, 500))
  }
  console.log('\nDone: ' + ok + ' ok, ' + fail + ' failed')
  console.log('Password for all: Test1234!')
}

run()
