import type { Session } from '@supabase/supabase-js'
import { BackupPanel } from '../components/BackupPanel'
import { FileImport } from '../components/FileImport'
import { SeedImport } from '../components/SeedImport'
import { useItems } from '../lib/items-context'
import { supabase } from '../lib/supabase'

export function Settings({ session }: { session: Session }) {
  const { items } = useItems()
  return (
    <main>
      <header className="topbar">
        <h1>Settings</h1>
      </header>
      <section className="pad stack">
        <p>
          Signed in as <b>{session.user.email}</b>
          <br />
          <span className="muted">{items.length} items in the database</span>
        </p>

        <h2>Add items from a file</h2>
        <p className="muted">
          For clothes Claude tagged from your photos: choose <code>items.json</code> and the photos together (select them all in the folder). Each item is
          added with its photo. A name already in your closet is not added twice, but if that item has no photo yet, it gets this one.
        </p>
        <FileImport />

        <h2>Starter items</h2>
        <p className="muted">
          Adds the items from <code>seed_items.json</code> (no photos). Items whose name is already in your closet are skipped, so this is safe to run
          twice.
        </p>
        <SeedImport />

        <h2>Backup</h2>
        <p className="muted">
          All your items, saved outfits, wear log and trips in one file (photos stay in the cloud and aren't in the file). Importing adds or updates, and
          never deletes.
        </p>
        <BackupPanel />

        <h2>Install</h2>
        <p className="muted">
          On Android, open the browser menu and choose “Add to Home screen” (or “Install app”) to use Wardrobe like an app. On a Mac in Chrome or Edge,
          use the install icon in the address bar.
        </p>

        <h2>Account</h2>
        <button className="btn" onClick={() => void supabase.auth.signOut()}>
          Sign out
        </button>

      </section>
    </main>
  )
}
