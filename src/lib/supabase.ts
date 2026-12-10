import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isConfigured = Boolean(url && anonKey)

export const supabase = createClient(url ?? 'http://localhost', anonKey ?? 'missing', {
  auth: {
    // PKCE puts the magic-link result in ?code=…, which doesn't clash with the
    // hash router (implicit flow would put tokens in #…).
    flowType: 'pkce',
    detectSessionInUrl: true,
    persistSession: true,
    autoRefreshToken: true,
  },
})

export const PHOTO_BUCKET = 'wardrobe-photos'

/** Where magic links send you back to: this app's root, local or on Pages. */
export const redirectUrl = () => new URL(import.meta.env.BASE_URL, window.location.origin).toString()
