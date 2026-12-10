import type { Session } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import { HashRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { ItemsProvider } from './lib/store'
import { isConfigured, supabase } from './lib/supabase'
import { Builder } from './screens/Builder'
import { Closet } from './screens/Closet'
import { ItemDetail } from './screens/ItemDetail'
import { ItemForm } from './screens/ItemForm'
import { Login } from './screens/Login'
import { Settings } from './screens/Settings'

function useSession() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s)
      // Drop the ?code=… the magic link brought, keeping the #route.
      if (s && window.location.search.includes('code=')) {
        window.history.replaceState(null, '', window.location.pathname + window.location.hash)
      }
    })
    return () => data.subscription.unsubscribe()
  }, [])
  return session
}

export function App() {
  const session = useSession()

  if (!isConfigured)
    return (
      <main className="login">
        <h1>Wardrobe</h1>
        <p className="error">
          Supabase isn't configured. Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> in <code>.env</code>.
        </p>
      </main>
    )
  if (session === undefined) return <p className="pad muted">Loading…</p>
  if (!session) return <Login />

  return (
    <ItemsProvider userId={session.user.id}>
      <HashRouter>
        <div className="app">
          <Routes>
            <Route path="/" element={<Closet />} />
            <Route path="/outfits" element={<Builder />} />
            <Route path="/add" element={<ItemForm key="add" />} />
            <Route path="/item/:id" element={<ItemDetail />} />
            <Route path="/item/:id/edit" element={<ItemForm />} />
            <Route path="/settings" element={<Settings session={session} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <nav className="tabbar">
            <NavLink to="/" end>
              <span aria-hidden>👔</span>Closet
            </NavLink>
            <NavLink to="/outfits">
              <span aria-hidden>✨</span>Outfits
            </NavLink>
            <NavLink to="/add">
              <span aria-hidden>＋</span>Add
            </NavLink>
            <NavLink to="/settings">
              <span aria-hidden>⚙︎</span>Settings
            </NavLink>
          </nav>
        </div>
      </HashRouter>
    </ItemsProvider>
  )
}
