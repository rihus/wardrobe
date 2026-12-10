import { useState } from 'react'
import { preparePhoto } from '../lib/image'
import { planItemsImport, type ImportPlan } from '../lib/import'
import { useItems } from '../lib/items-context'

/** Settings → "Add items from a file": items.json plus its photos, chosen together. */
export function FileImport() {
  const { items, createItem, updateItem } = useItems()
  const [files, setFiles] = useState<Map<string, File>>(new Map())
  const [plan, setPlan] = useState<ImportPlan | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  const pick = async (list: FileList | null) => {
    setMsg(null)
    setPlan(null)
    if (!list?.length) return
    const all = [...list]
    const json = all.filter((f) => f.name.toLowerCase().endsWith('.json'))
    if (json.length !== 1) {
      setMsg(json.length ? 'Choose just one .json file, plus the photos.' : 'Include the items.json file along with the photos.')
      return
    }
    try {
      const raw: unknown = JSON.parse(await json[0].text())
      const photos = all.filter((f) => f !== json[0])
      setFiles(new Map(photos.map((f) => [f.name, f])))
      setPlan(planItemsImport(items, raw, photos.map((f) => f.name)))
    } catch (e) {
      setMsg(`Couldn't read ${json[0].name}: ${(e as Error).message}`)
    }
  }

  const run = async () => {
    if (!plan) return
    const failed: string[] = []
    let added = 0
    let photos = 0
    for (const [n, { id, name, photo }] of plan.photoOnly.entries()) {
      setBusy(`Adding photo ${n + 1} of ${plan.photoOnly.length}…`)
      try {
        const file = files.get(photo)
        if (file) {
          await updateItem(id, {}, await preparePhoto(file))
          photos++
        }
      } catch (e) {
        failed.push(`${name} (${(e as Error).message})`)
      }
    }
    for (const [n, { input, photo }] of plan.toAdd.entries()) {
      setBusy(`Adding ${n + 1} of ${plan.toAdd.length}…`)
      try {
        const file = photo ? files.get(photo) : undefined
        await createItem(input, file ? await preparePhoto(file) : null)
        added++
      } catch (e) {
        failed.push(`${input.name} (${(e as Error).message})`)
      }
    }
    setBusy(null)
    setPlan(null)
    setMsg(
      `Added ${added} item${added === 1 ? '' : 's'}${photos ? `; photo added to ${photos} existing item${photos === 1 ? '' : 's'}` : ''}.` +
        (failed.length ? ` Failed: ${failed.join('; ')}.` : ''),
    )
  }

  const withPhoto = plan?.toAdd.filter((x) => x.photo).length ?? 0

  return (
    <div className="stack">
      <label className="btn">
        Choose items.json and photos…
        <input hidden type="file" multiple accept=".json,application/json,image/*" onChange={(e) => void pick(e.target.files)} />
      </label>
      {plan && (
        <div className="stack">
          <p>
            {plan.toAdd.length} new item{plan.toAdd.length === 1 ? '' : 's'}
            {plan.toAdd.length > 0 && ` (${withPhoto} with a photo)`}
            {plan.photoOnly.length > 0 && `; ${plan.photoOnly.length} item${plan.photoOnly.length === 1 ? '' : 's'} already in your closet will get a photo`}
            {plan.skipped.length > 0 && `; ${plan.skipped.length} already in your closet, skipped`}.
          </p>
          {plan.missingPhotos.length > 0 && <p className="error">Photos not among the chosen files: {plan.missingPhotos.join(', ')}</p>}
          {plan.invalid.length > 0 && (
            <p className="error">Can't add: {plan.invalid.map((i) => `${i.name} (${i.errors.join('; ')})`).join(', ')}</p>
          )}
          <button className="btn btn--primary" disabled={!!busy || !(plan.toAdd.length + plan.photoOnly.length)} onClick={() => void run()}>
            {busy ??
              `Add ${[
                plan.toAdd.length && `${plan.toAdd.length} item${plan.toAdd.length === 1 ? '' : 's'}`,
                plan.photoOnly.length && `${plan.photoOnly.length} photo${plan.photoOnly.length === 1 ? '' : 's'}`,
              ]
                .filter(Boolean)
                .join(' + ')}`}
          </button>
        </div>
      )}
      {msg && <p className="muted">{msg}</p>}
    </div>
  )
}
