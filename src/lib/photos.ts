import { useEffect, useState } from 'react'
import { PHOTO_BUCKET, supabase } from './supabase'
import type { PreparedPhoto } from './image'

// Signed URLs for the private bucket. Requests made in the same tick are
// batched into one createSignedUrls call, and results are cached until shortly
// before they expire, so a grid of 100 photos costs one request.

const TTL_SECONDS = 60 * 60
const cache = new Map<string, { url: string; expires: number }>()
const waiting = new Map<string, ((url: string | null) => void)[]>()
let flushQueued = false

function fresh(path: string) {
  const hit = cache.get(path)
  return hit && hit.expires > Date.now() ? hit.url : null
}

async function flush() {
  flushQueued = false
  const batch = new Map(waiting)
  waiting.clear()
  const paths = [...batch.keys()]
  if (!paths.length) return
  const { data, error } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(paths, TTL_SECONDS)
  const expires = Date.now() + (TTL_SECONDS - 300) * 1000
  const byPath = new Map<string, string>()
  if (!error && data) for (const d of data) if (d.path && d.signedUrl) byPath.set(d.path, d.signedUrl)
  for (const [path, resolvers] of batch) {
    const url = byPath.get(path) ?? null
    if (url) cache.set(path, { url, expires })
    for (const r of resolvers) r(url)
  }
}

export function signedUrl(path: string): Promise<string | null> {
  const hit = fresh(path)
  if (hit) return Promise.resolve(hit)
  return new Promise((resolve) => {
    const list = waiting.get(path) ?? []
    list.push(resolve)
    waiting.set(path, list)
    if (!flushQueued) {
      flushQueued = true
      queueMicrotask(() => void flush())
    }
  })
}

export function usePhotoUrl(path: string | null | undefined): string | null {
  // Keyed by path so a stale URL is never shown for a different photo.
  const [got, setGot] = useState<{ path: string; url: string | null } | null>(null)
  useEffect(() => {
    if (!path) return
    let live = true
    void signedUrl(path).then((url) => live && setGot({ path, url }))
    return () => {
      live = false
    }
  }, [path])
  if (!path) return null
  return got?.path === path ? got.url : fresh(path)
}

export async function uploadPhoto(userId: string, itemId: string, photo: PreparedPhoto): Promise<string> {
  const path = `${userId}/${itemId}.${photo.ext}`
  const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, photo.blob, {
    upsert: true,
    contentType: photo.ext === 'webp' ? 'image/webp' : 'image/jpeg',
    // Short: a replaced photo keeps the same path, so long caching would show the old one.
    cacheControl: '3600',
  })
  if (error) throw new Error(`Photo upload failed: ${error.message}`)
  cache.delete(path)
  return path
}

export async function deletePhoto(path: string) {
  cache.delete(path)
  await supabase.storage.from(PHOTO_BUCKET).remove([path])
}
