import { createContext, useContext } from 'react'
import type { PreparedPhoto } from './image'
import type { Item, ItemInput } from './types'

export interface ItemsState {
  userId: string
  items: Item[]
  loading: boolean
  error: string | null
  reload: () => Promise<void>
  getItem: (id: string) => Item | undefined
  createItem: (input: ItemInput, photo?: PreparedPhoto | null) => Promise<Item>
  updateItem: (id: string, patch: Partial<ItemInput>, photo?: PreparedPhoto | null) => Promise<Item>
  deleteItem: (item: Item) => Promise<void>
  insertMany: (inputs: ItemInput[]) => Promise<Item[]>
}

export const ItemsContext = createContext<ItemsState | null>(null)

export function useItems() {
  const v = useContext(ItemsContext)
  if (!v) throw new Error('useItems outside ItemsProvider')
  return v
}
