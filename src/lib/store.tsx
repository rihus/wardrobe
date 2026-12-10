import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ItemsContext, type ItemsState } from './items-context'
import { supabase } from './supabase'
import { deletePhoto, uploadPhoto } from './photos'
import type { PreparedPhoto } from './image'
import type { Item, ItemInput } from './types'

// The whole closet is small (tens to a few hundred rows), so it is loaded once
// and kept in memory; every write updates the local copy from what the
// database returned.

const TABLE = 'wardrobe_items'

export function ItemsProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [items, setItems] = useState<Item[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchItems = useCallback(async () => {
    const { data, error } = await supabase.from(TABLE).select('*').order('created_at')
    if (error) setError(error.message)
    else {
      setError(null)
      setItems(data as Item[])
    }
    setLoading(false)
  }, [])

  const reload = useCallback(async () => {
    setLoading(true)
    await fetchItems()
  }, [fetchItems])

  useEffect(() => {
    // fetchItems sets state only after its await, not synchronously.
    // oxlint-disable-next-line react/set-state-in-effect
    void fetchItems()
  }, [fetchItems, userId])

  const replace = (row: Item) => setItems((xs) => xs.map((x) => (x.id === row.id ? row : x)))

  const createItem = useCallback(
    async (input: ItemInput, photo?: PreparedPhoto | null) => {
      // Id chosen here so the photo can be uploaded to {user}/{id} before the row exists;
      // a failed upload then leaves nothing behind.
      const id = crypto.randomUUID()
      const photo_path = photo ? await uploadPhoto(userId, id, photo) : null
      const { data, error } = await supabase
        .from(TABLE)
        .insert({ ...input, id, photo_path })
        .select()
        .single()
      if (error) {
        if (photo_path) await deletePhoto(photo_path)
        throw new Error(error.message)
      }
      setItems((xs) => [...xs, data as Item])
      return data as Item
    },
    [userId],
  )

  const updateItem = useCallback(
    async (id: string, patch: Partial<ItemInput>, photo?: PreparedPhoto | null) => {
      const before = items.find((x) => x.id === id)
      let photo_path: string | undefined
      if (photo) {
        photo_path = await uploadPhoto(userId, id, photo)
        // .webp ↔ .jpg fallback changes the file name; drop the old file.
        if (before?.photo_path && before.photo_path !== photo_path) await deletePhoto(before.photo_path)
      }
      const { data, error } = await supabase
        .from(TABLE)
        .update(photo_path ? { ...patch, photo_path } : patch)
        .eq('id', id)
        .select()
        .single()
      if (error) throw new Error(error.message)
      replace(data as Item)
      return data as Item
    },
    [items, userId],
  )

  const deleteItem = useCallback(async (item: Item) => {
    const { error } = await supabase.from(TABLE).delete().eq('id', item.id)
    if (error) throw new Error(error.message)
    if (item.photo_path) await deletePhoto(item.photo_path)
    setItems((xs) => xs.filter((x) => x.id !== item.id))
  }, [])

  const insertMany = useCallback(async (inputs: ItemInput[]) => {
    if (!inputs.length) return []
    const { data, error } = await supabase.from(TABLE).insert(inputs).select()
    if (error) throw new Error(error.message)
    setItems((xs) => [...xs, ...(data as Item[])])
    return data as Item[]
  }, [])

  const value = useMemo<ItemsState>(
    () => ({
      userId,
      items,
      loading,
      error,
      reload,
      getItem: (id) => items.find((x) => x.id === id),
      createItem,
      updateItem,
      deleteItem,
      insertMany,
    }),
    [userId, items, loading, error, reload, createItem, updateItem, deleteItem, insertMany],
  )

  return <ItemsContext.Provider value={value}>{children}</ItemsContext.Provider>
}
