import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Chips } from '../components/Chips'
import { Photo } from '../components/Photo'
import { CATEGORY_HINTS, guessPhotoColors, typeInfo } from '../lib/guess'
import { preparePhoto, type PreparedPhoto } from '../lib/image'
import { useItems } from '../lib/items-context'
import type { Item, ItemInput } from '../lib/types'
import {
  CATEGORIES,
  CATEGORY_LABELS,
  COLOR_HEX,
  COLORS,
  FORMALITIES,
  FORMALITY_LABELS,
  PATTERNS,
  PATTERN_HINTS,
  STATUSES,
  STATUS_LABELS,
  SUBCATEGORY_PRESETS,
  WARMTHS,
  cap,
  type Category,
  type Color,
  type Formality,
  type Pattern,
  type Status,
  type Warmth,
} from '../lib/vocab'

interface Draft {
  name: string
  category: Category | null
  subcategory: string | null
  color_primary: Color | null
  color_secondary: Color | null
  pattern: Pattern | null
  formality: Formality | null
  warmth: Warmth | null
  status: Status
  brand: string | null
  fit_notes: string
  condition_notes: string
}

const blank: Draft = {
  name: '',
  category: null,
  subcategory: null,
  color_primary: null,
  color_secondary: null,
  pattern: 'solid',
  formality: null,
  warmth: 'mid',
  status: 'undecided',
  brand: null,
  fit_notes: '',
  condition_notes: '',
}

const fromItem = (i: Item): Draft => ({
  name: i.name,
  category: i.category,
  subcategory: i.subcategory,
  color_primary: i.color_primary,
  color_secondary: i.color_secondary,
  pattern: i.pattern,
  formality: i.formality,
  warmth: i.warmth,
  status: i.status,
  brand: i.brand,
  fit_notes: i.fit_notes ?? '',
  condition_notes: i.condition_notes ?? '',
})

const uniq = (xs: (string | null | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x))]

const colorOptions = COLORS.map((c) => ({ value: c, label: c, swatch: COLOR_HEX[c] }))

function Field({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) {
  return (
    <fieldset className="field">
      <legend>
        {label}
        {required && <span className="req"> *</span>}
      </legend>
      {children}
    </fieldset>
  )
}

export function ItemForm() {
  const { id } = useParams()
  const { items, getItem, createItem, updateItem, deleteItem, loading } = useItems()
  const navigate = useNavigate()
  const existing = id ? getItem(id) : undefined

  const [params] = useSearchParams()
  // /add?status=wishlist (from Gaps) starts a wishlist item.
  const startStatus = STATUSES.find((x) => x === params.get('status')) ?? blank.status
  const [d, setD] = useState<Draft>(() => (existing ? fromItem(existing) : { ...blank, status: startStatus }))
  const [photo, setPhoto] = useState<PreparedPhoto | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)

  // Item list may arrive after a direct page load of /item/:id/edit.
  const [loadedId, setLoadedId] = useState(existing?.id)
  if (existing && loadedId !== existing.id) {
    setLoadedId(existing.id)
    setD(fromItem(existing))
  }

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }))

  // Fields the person has chosen themselves; guesses never overwrite these.
  // Editing an existing item counts every field as chosen.
  const [touched, setTouched] = useState<ReadonlySet<keyof Draft>>(
    () => new Set<keyof Draft>(existing ? ['color_primary', 'color_secondary', 'formality', 'warmth'] : []),
  )
  const choose = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setTouched((t) => new Set(t).add(k))
    set(k, v)
  }
  const [colorGuessed, setColorGuessed] = useState(false)

  const chooseType = (sub: string | null) => {
    const info = typeInfo(d.category, sub)
    setD((x) => ({
      ...x,
      subcategory: sub,
      formality: info && !touched.has('formality') ? info.formality : x.formality,
      warmth: info && !touched.has('warmth') ? info.warmth : x.warmth,
    }))
  }
  const info = typeInfo(d.category, d.subcategory)

  const subOptions = useMemo(() => {
    if (!d.category) return []
    const used = items.filter((i) => i.category === d.category).map((i) => i.subcategory)
    return uniq([...SUBCATEGORY_PRESETS[d.category], ...used, d.subcategory]).map((s) => ({ value: s, label: s }))
  }, [items, d.category, d.subcategory])

  const brandOptions = useMemo(
    () => uniq([...items.map((i) => i.brand), d.brand]).sort((a, b) => a.localeCompare(b)).map((b) => ({ value: b, label: b })),
    [items, d.brand],
  )

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setBusy('Processing photo…')
    setError(null)
    try {
      const p = await preparePhoto(file)
      setPhoto(p)
      setPreview(URL.createObjectURL(p.blob))
      if (!touched.has('color_primary')) {
        const g = await guessPhotoColors(p.blob).catch(() => null)
        if (g) {
          setD((x) => ({ ...x, color_primary: g.primary, color_secondary: touched.has('color_secondary') ? x.color_secondary : g.secondary }))
          setColorGuessed(true)
        }
      }
    } catch (e) {
      setError(`Couldn't read that photo: ${(e as Error).message}`)
    } finally {
      setBusy(null)
    }
  }

  const missing = (
    [
      ['name', d.name.trim()],
      ['category', d.category],
      ['color', d.color_primary],
      ['pattern', d.pattern],
      ['formality', d.formality],
      ['warmth', d.warmth],
    ] as const
  )
    .filter(([, v]) => !v)
    .map(([k]) => k)

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (missing.length) {
      setError(`Still needed: ${missing.join(', ')}`)
      return
    }
    const input: ItemInput = {
      name: d.name.trim(),
      category: d.category!,
      subcategory: d.subcategory,
      color_primary: d.color_primary!,
      color_secondary: d.color_secondary,
      pattern: d.pattern!,
      formality: d.formality!,
      warmth: d.warmth!,
      status: d.status,
      brand: d.brand,
      fit_notes: d.fit_notes.trim() || null,
      condition_notes: d.condition_notes.trim() || null,
      in_laundry: existing?.in_laundry ?? false,
    }
    setBusy('Saving…')
    setError(null)
    try {
      const saved = existing ? await updateItem(existing.id, input, photo) : await createItem(input, photo)
      navigate(`/item/${saved.id}`, { replace: true })
    } catch (e) {
      setError((e as Error).message)
      setBusy(null)
    }
  }

  const remove = async () => {
    if (!existing || !confirm(`Delete "${existing.name}" and its photo? This can't be undone.`)) return
    setBusy('Deleting…')
    try {
      await deleteItem(existing)
      navigate('/', { replace: true })
    } catch (e) {
      setError((e as Error).message)
      setBusy(null)
    }
  }

  if (id && !existing) return <p className="pad muted">{loading ? 'Loading…' : 'Item not found.'}</p>

  const photoItem = {
    name: d.name,
    category: d.category ?? 'shirt',
    color_primary: d.color_primary ?? 'light grey',
    color_secondary: d.color_secondary,
    photo_path: existing?.photo_path ?? null,
  }

  return (
    <main>
      <header className="topbar">
        <button type="button" className="btn btn--small" onClick={() => navigate(-1)}>
          Cancel
        </button>
        <h1 className="topbar__title">{existing ? 'Edit item' : 'Add item'}</h1>
      </header>

      <form className="pad stack form" onSubmit={save}>
        <div className="photo-pick">
          {preview ? <img className="photo photo--large" src={preview} alt="New photo" /> : <Photo item={photoItem} className="photo--large" />}
          <div className="row">
            <button type="button" className="btn" onClick={() => cameraRef.current?.click()}>
              📷 Take photo
            </button>
            <button type="button" className="btn" onClick={() => galleryRef.current?.click()}>
              🖼 From gallery
            </button>
          </div>
          {photo && (
            <p className="muted small">
              {photo.width}×{photo.height} · {Math.round(photo.blob.size / 1024)} KB {photo.ext.toUpperCase()}
            </p>
          )}
          <input ref={cameraRef} hidden type="file" accept="image/*" capture="environment" onChange={(e) => void onFile(e.target.files?.[0])} />
          <input ref={galleryRef} hidden type="file" accept="image/*" onChange={(e) => void onFile(e.target.files?.[0])} />
        </div>

        <label className="field">
          <span>
            Name<span className="req"> *</span>
          </span>
          <input value={d.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Cream corduroy blazer" />
        </label>

        <Field label="Category" required>
          <Chips
            options={CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABELS[c] }))}
            value={d.category}
            onChange={(v) => setD((x) => ({ ...x, category: v, subcategory: v === x.category ? x.subcategory : null }))}
          />
          {d.category && <p className="hint">{CATEGORY_HINTS[d.category]}</p>}
        </Field>

        {d.category && (
          <Field label="Type">
            <Chips options={subOptions} value={d.subcategory} allowClear onChange={chooseType} onAddNew={(t) => chooseType(t.toLowerCase())} />
            {info && <p className="hint">{info.hint}</p>}
          </Field>
        )}

        <Field label="Main color" required>
          <Chips
            options={colorOptions}
            value={d.color_primary}
            onChange={(v) => {
              setColorGuessed(false)
              choose('color_primary', v)
            }}
          />
          {colorGuessed && <p className="hint">Picked from the photo: check it matches, and tap another color if not.</p>}
        </Field>

        <Field label="Second color">
          <Chips options={colorOptions} value={d.color_secondary} allowClear onChange={(v) => choose('color_secondary', v)} />
          <p className="hint">Only for a clear second color: trim, stripes, a check. Leave empty for one-color items.</p>
        </Field>

        <Field label="Pattern" required>
          <Chips options={PATTERNS.map((p) => ({ value: p, label: PATTERN_HINTS[p] }))} value={d.pattern} onChange={(v) => set('pattern', v)} />
        </Field>

        <Field label="Formality" required>
          <Chips options={FORMALITIES.map((f) => ({ value: f, label: `${f} · ${FORMALITY_LABELS[f]}` }))} value={d.formality} onChange={(v) => choose('formality', v)} />
          {info && !touched.has('formality') && (
            <p className="hint">
              Usual for {d.subcategory}: {info.formality} · {FORMALITY_LABELS[info.formality]}
            </p>
          )}
        </Field>

        <Field label="Warmth" required>
          <Chips options={WARMTHS.map((w) => ({ value: w, label: cap(w) }))} value={d.warmth} onChange={(v) => choose('warmth', v)} />
        </Field>

        <Field label="Status">
          <Chips options={STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }))} value={d.status} onChange={(v) => v && set('status', v)} />
        </Field>

        <Field label="Brand">
          <Chips options={brandOptions} value={d.brand} allowClear onChange={(v) => set('brand', v)} onAddNew={(t) => set('brand', t)} />
        </Field>

        <label className="field">
          <span>Fit notes</span>
          <textarea rows={2} value={d.fit_notes} onChange={(e) => set('fit_notes', e.target.value)} placeholder="e.g. tight across back" />
        </label>

        <label className="field">
          <span>Condition notes</span>
          <textarea rows={2} value={d.condition_notes} onChange={(e) => set('condition_notes', e.target.value)} placeholder="e.g. scuffed toes" />
        </label>

        {error && <p className="error">{error}</p>}

        <div className="savebar">
          <button className="btn btn--primary btn--block" disabled={!!busy}>
            {busy ?? (existing ? 'Save changes' : 'Add to closet')}
          </button>
        </div>

        {existing && (
          <button type="button" className="btn btn--danger" onClick={() => void remove()} disabled={!!busy}>
            Delete item
          </button>
        )}
      </form>
    </main>
  )
}
