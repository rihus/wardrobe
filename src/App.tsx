import type { Session } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import { HashRouter, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { CLOSET_PATHS, OUTFIT_PATHS } from './lib/labels'
import { ItemsProvider } from './lib/store'
import { isConfigured, supabase } from './lib/supabase'
import { Builder } from './screens/Builder'
import { Closet } from './screens/Closet'
import { Cull } from './screens/Cull'
import { Gaps } from './screens/Gaps'
import { ItemDetail } from './screens/ItemDetail'
import { ItemForm } from './screens/ItemForm'
import { Login } from './screens/Login'
import { Settings } from './screens/Settings'
import { Today } from './screens/Today'
import { TripEdit, TripList } from './screens/Trips'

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
        <AppRoutes session={session} />
      </HashRouter>
    </ItemsProvider>
  )
}

function TabBar() {
  const { pathname } = useLocation()
  // A tab stays lit on its sub-screens (Closet → Cull, Gaps, an item; Outfits → Today, Trips).
  const closet = CLOSET_PATHS.includes(pathname) || (pathname.startsWith('/item/') && !pathname.endsWith('/edit'))
  const outfits = OUTFIT_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  const cls = (on: boolean) => ({ isActive }: { isActive: boolean }) => (on || isActive ? 'active' : undefined)
  return (
    <nav className="tabbar">
      <NavLink to="/" end className={cls(closet)}>
        <span aria-hidden>👔</span>Closet
      </NavLink>
      <NavLink to="/outfits" className={cls(outfits)}>
        <span aria-hidden>✨</span>Outfits
      </NavLink>
      <NavLink to="/add" className={cls(false)}>
        <span aria-hidden>＋</span>Add
      </NavLink>
      <NavLink to="/settings" className={cls(false)}>
        <span aria-hidden>⚙︎</span>Settings
      </NavLink>
    </nav>
  )
}

/** Routes and the tab bar (signed in). Exported so screens can be tried without a login. */
export function AppRoutes({ session }: { session: Session }) {
  return (
    <div className="app">
      <Routes>
        <Route path="/" element={<Closet />} />
        <Route path="/cull" element={<Cull />} />
        <Route path="/gaps" element={<Gaps />} />
        <Route path="/outfits" element={<Builder />} />
        <Route path="/today" element={<Today />} />
        <Route path="/trips" element={<TripList />} />
        <Route path="/trips/:id" element={<TripEdit key="trip" />} />
        <Route path="/add" element={<ItemForm key="add" />} />
        <Route path="/item/:id" element={<ItemDetail />} />
        <Route path="/item/:id/edit" element={<ItemForm />} />
        <Route path="/settings" element={<Settings session={session} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <TabBar />
    </div>
  )
}
