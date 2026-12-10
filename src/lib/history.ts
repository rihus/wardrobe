import { supabase } from './supabase'

// Reads of the wear log and saved outfits (writes are in outfits.ts).

export interface WearEntry {
  id: string
  worn_on: string // YYYY-MM-DD
  occasion: string | null
  item_ids: string[]
  outfit_id: string | null
  notes: string | null
  created_at: string
}

export interface SavedOutfit {
  id: string
  name: string
  occasion: string | null
  notes: string | null
  created_at: string
  item_ids: string[]
}

/** Newest first. */
export async function loadWearLog(limit = 60): Promise<WearEntry[]> {
  const { data, error } = await supabase
    .from('wardrobe_wear_log')
    .select('id, worn_on, occasion, item_ids, outfit_id, notes, created_at')
    .order('worn_on', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw new Error(error.message)
  return data as WearEntry[]
}

/** Newest first, each with its item ids. */
export async function loadOutfits(): Promise<SavedOutfit[]> {
  const { data, error } = await supabase
    .from('wardrobe_outfits')
    .select('id, name, occasion, notes, created_at, wardrobe_outfit_items(item_id)')
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  type Row = Omit<SavedOutfit, 'item_ids'> & { wardrobe_outfit_items: { item_id: string }[] }
  return (data as Row[]).map(({ wardrobe_outfit_items, ...o }) => ({ ...o, item_ids: wardrobe_outfit_items.map((x) => x.item_id) }))
}

export async function deleteOutfit(id: string): Promise<void> {
  const { error } = await supabase.from('wardrobe_outfits').delete().eq('id', id)
  if (error) throw new Error(error.message)
}
