import { useState } from 'react'
import { checkBackup, downloadJson, exportAll, importAll, type ImportCheck } from '../lib/backup'
import { localToday } from '../lib/engine'
import { useItems } from '../lib/items-context'

/** Settings → export everything as JSON, or import such a file (adds or updates, never deletes). */
export function BackupPanel() {
  const { reload } = useItems()
  const [busy, setBusy] = useState<string | null>(null)
  const [check, setCheck] = useState<ImportCheck | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  const run = async (label: string, f: () => Promise<void>) => {
    setBusy(label)
    setMsg(null)
    try {
      await f()
    } catch (e) {
      setMsg(`Failed: ${(e as Error).message}`)
    } finally {
      setBusy(null)
    }
  }

  const doExport = () =>
    run('Exporting…', async () => {
      const b = await exportAll()
      downloadJson(b, `wardrobe-${localToday()}.json`)
      setMsg(`Exported ${b.items.length} items, ${b.outfits.length} outfits, ${b.wear_log.length} wear-log days and ${b.trips.length} trips.`)
    })

  const pick = async (f: File | undefined) => {
    setMsg(null)
    setCheck(null)
    if (!f) return
    try {
      setCheck(checkBackup(JSON.parse(await f.text())))
    } catch (e) {
      setMsg(`Couldn't read ${f.name}: ${(e as Error).message}`)
    }
  }

  const doImport = () =>
    run('Importing…', async () => {
      if (!check?.backup) return
      await importAll(check.backup, setBusy)
      setCheck(null)
      await reload()
      setMsg('Imported.')
    })

  return (
    <div className="stack">
      <button className="btn" disabled={!!busy} onClick={() => void doExport()}>
        {busy === 'Exporting…' ? busy : 'Export all data (JSON)'}
      </button>
      <label className="btn">
        Import a Wardrobe JSON file…
        <input hidden type="file" accept=".json,application/json" onChange={(e) => void pick(e.target.files?.[0])} />
      </label>
      {check && (
        <div className="stack">
          {check.ok ? (
            <>
              <p>
                {check.counts.items} items, {check.counts.outfits} outfits, {check.counts.wear_log} wear-log days, {check.counts.trips} trips. Rows with the
                same id are updated, the rest added; nothing is deleted.
              </p>
              <button className="btn btn--primary" disabled={!!busy} onClick={() => void doImport()}>
                {busy ?? 'Import'}
              </button>
            </>
          ) : (
            <p className="error">Can't import: {check.errors.join('; ')}</p>
          )}
        </div>
      )}
      {msg && <p className="muted">{msg}</p>}
    </div>
  )
}
