import { supabase } from './supabase'

// Writes for the outfit builder. The wear-log trigger in the database keeps
// wardrobe_items.wear_count / last_worn_at up to date, so after logging, the
// caller just reloads the items.

/** Saves an outfit and its items; returns the new outfit id. */
export async function saveOutfit(name: string, occasion: string, itemIds: string[]): Promise<string> {
  const { data, error } = await supabase.from('wardrobe_outfits').insert({ name, occasion }).select('id').single()
  if (error) throw new Error(error.message)
  const id = (data as { id: string }).id
  const { error: e2 } = await supabase.from('wardrobe_outfit_items').insert(itemIds.map((item_id) => ({ outfit_id: id, item_id })))
  if (e2) {
    await supabase.from('wardrobe_outfits').delete().eq('id', id)
    throw new Error(e2.message)
  }
  return id
}

/** Logs the items as worn on `wornOn` (YYYY-MM-DD); returns the log row id. */
export async function logWear(wornOn: string, occasion: string, itemIds: string[], outfitId?: string | null): Promise<string> {
  const { data, error } = await supabase
    .from('wardrobe_wear_log')
    .insert({ worn_on: wornOn, occasion, item_ids: itemIds, outfit_id: outfitId ?? null })
    .select('id')
    .single()
  if (error) throw new Error(error.message)
  return (data as { id: string }).id
}

export async function deleteWear(id: string): Promise<void> {
  const { error } = await supabase.from('wardrobe_wear_log').delete().eq('id', id)
  if (error) throw new Error(error.message)
}
