import { NavLink } from 'react-router-dom'

// Second-level links under a tab (the tab bar stays at 4 tabs):
// Closet → Items / Cull / Gaps, Outfits → Suggest / Today / Trips.

const GROUPS = {
  closet: [
    ['/', 'Items'],
    ['/cull', 'Cull'],
    ['/gaps', 'Gaps'],
  ],
  outfits: [
    ['/outfits', 'Suggest'],
    ['/today', 'Today'],
    ['/trips', 'Trips'],
  ],
} as const

export function SubNav({ group }: { group: keyof typeof GROUPS }) {
  return (
    <nav className="subnav">
      {GROUPS[group].map(([to, label]) => (
        <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'subnav__on' : undefined)}>
          {label}
        </NavLink>
      ))}
    </nav>
  )
}
