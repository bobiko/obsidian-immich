import { moment, Notice, requestUrl, RequestUrlResponse } from 'obsidian'
import ImmichPlugin from './main'
import { isAfterToday, parseDay, searchWindow, yearsWithMonth } from './dateWindow'

export type ImmichMediaItem = {
  id: string,
  description: string,
  productUrl: string,
  baseUrl: string,
  mimeType: string,
  mediaMetadata: {
    creationTime: string
  },
  filename: string
}

// Minimal Immich asset type used by this plugin
export type ImmichAsset = {
  id: string
  type?: string
  originalFileName?: string
  exifInfo?: { dateTimeOriginal?: string }
  createdAt?: string
  localDateTime?: string
  isFavorite?: boolean
  duration?: string
  fileCreatedAt?: string
  fileModifiedAt?: string
  checksum?: string
}

/**
 * When the photo was taken, as wall-clock time where it was taken
 */
export function takenAt(asset: ImmichAsset): moment.Moment | null {
  // Immich stores localDateTime as local wall-clock time with a "Z" suffix; reading it as UTC keeps the wall time
  if (asset.localDateTime) return moment.utc(asset.localDateTime)
  const other = asset.exifInfo?.dateTimeOriginal || asset.createdAt || asset.fileCreatedAt
  return other ? moment(other) : null
}

// Safety cap on search pages per year (250 assets each)
const MAX_SEARCH_PAGES = 40

type SearchResponse = { assets?: { items?: ImmichAsset[], total?: number, nextPage?: string | null } }

export default class PhotosApi {
  plugin: ImmichPlugin
  // Last base URL that answered, tried first so a dead local URL does not slow every request
  lastWorkingUrl?: string
  // Session cache of listRecentAssets by YYYY-MM-DD
  private assetsByDate = new Map<string, Promise<{ items: ImmichMediaItem[], usedBaseUrl: string }>>()

  constructor(plugin: ImmichPlugin) {
    this.plugin = plugin
  }

  private get headers() {
    return {
      'Content-Type': 'application/json',
      'x-api-key': this.plugin.settings.immichApiKey || ''
    }
  }

  private get baseUrls(): string[] {
    const s = this.plugin.settings
    const local = s.immichLocalUrl?.trim()
    const remote = s.immichRemoteUrl?.trim()
    const urls = (s.preferLocal ? [local, remote] : [remote, local]).filter(Boolean) as string[]
    if (this.lastWorkingUrl && urls.includes(this.lastWorkingUrl)) {
      return [this.lastWorkingUrl, ...urls.filter(u => u !== this.lastWorkingUrl)]
    }
    return urls
  }

  /**
   * Make an authenticated request to Immich API (tries local, then remote)
   */
  async requestRaw(endpoint: string, init: RequestInit = {}): Promise<{ resp: RequestUrlResponse, usedBaseUrl: string }> {
    const urls = this.baseUrls
    if (urls.length === 0) {
      throw new Error('Immich base URL is not configured')
    }
    let lastErr: any
    for (const base of urls) {
      const url = base + endpoint
      let resp: RequestUrlResponse
      try {
        resp = await requestUrl({
          url,
          method: (init.method || 'GET') as any,
          headers: { ...this.headers, ...(init.headers as any || {}) },
          body: init.body as any,
          throw: false
        })
      } catch (e) {
        // Network error (host unreachable, DNS, TLS): try the next URL
        console.warn(`[Immich] ${base} unreachable:`, e)
        lastErr = e
        continue
      }
      if (resp.status >= 200 && resp.status < 300) {
        this.lastWorkingUrl = base
        return { resp, usedBaseUrl: base }
      }
      if (resp.status === 401 || resp.status === 403) {
        // The server answered, so the other URL would reject the key too
        throw new Error(`Immich rejected the API key (${resp.status}). Check the key in plugin settings.`)
      }
      lastErr = new Error(`Immich request failed ${resp.status} at ${url}`)
    }
    throw lastErr || new Error('Immich request failed')
  }

  async request<T = unknown>(endpoint: string, init: RequestInit = {}): Promise<{ data: T, usedBaseUrl: string }> {
    const { resp, usedBaseUrl } = await this.requestRaw(endpoint, init)
    const ct = resp.headers['content-type'] || ''
    const data = ct.includes('application/json') ? resp.json : resp.text
    return { data: data as T, usedBaseUrl }
  }

  /**
   * List assets taken on the note's calendar day (month and day) in every year of the library,
   * newest year first. Uses the metadata search, because /api/memories only covers dates around today.
   * Results are cached in memory for the session, except for today or later dates (new photos must show up
   * without a restart), failed lookups and partial results (some years failed).
   */
  listRecentAssets(targetDate?: string): Promise<{ items: ImmichMediaItem[], usedBaseUrl: string }> {
    const today = moment().format('YYYY-MM-DD')
    const dateToFetch = targetDate || today
    const run = () => this.fetchAssetsByDate(dateToFetch).then(({ partial, ...result }) => ({ partial, result }))
    if (dateToFetch >= today) return run().then(r => r.result)

    const cached = this.assetsByDate.get(dateToFetch)
    if (cached) return cached
    const attempt = run()
    const promise = attempt.then(r => r.result)
    this.assetsByDate.set(dateToFetch, promise)
    const forget = () => {
      if (this.assetsByDate.get(dateToFetch) === promise) this.assetsByDate.delete(dateToFetch)
    }
    attempt.then(r => { if (r.partial) forget() }, forget)
    return promise
  }

  private async fetchAssetsByDate(dateToFetch: string): Promise<{ items: ImmichMediaItem[], usedBaseUrl: string, partial: boolean }> {
    const day = parseDay(dateToFetch)
    if (!day) throw new Error(`Invalid date: ${dateToFetch}`)

    // Ask the timeline which years have photos in this month, instead of querying every year blindly
    const buckets = await this.request<{ timeBucket: string, count: number }[]>('/api/timeline/buckets')
    let usedBaseUrl = buckets.usedBaseUrl
    const years = yearsWithMonth(Array.isArray(buckets.data) ? buckets.data : [], day.month, moment().year())
      // A day later than today in the current year has no photos yet
      .filter(year => !isAfterToday(year, day.month, day.day))

    const results = await Promise.allSettled(years.map(async year => {
      const window = searchWindow(year, day.month, day.day)
      if (!window) return [] // 29 February in a non-leap year
      const found: ImmichAsset[] = []
      let page = 1
      for (let fetched = 0; fetched < MAX_SEARCH_PAGES; fetched++) {
        const res: { data: SearchResponse, usedBaseUrl: string } = await this.request<SearchResponse>('/api/search/metadata', {
          method: 'POST',
          body: JSON.stringify({ ...window, visibility: 'timeline', size: 250, page })
        })
        usedBaseUrl = res.usedBaseUrl
        const assets = res.data?.assets
        if (assets?.items && Array.isArray(assets.items)) found.push(...assets.items)
        const next = assets?.nextPage ? Number(assets.nextPage) : null
        // Stop on the last page, on a bad token, or when the server does not advance
        if (next === null || !Number.isFinite(next) || next === page) break
        page = next
      }
      return found
    }))

    const perYear: ImmichAsset[][] = []
    const failures: unknown[] = []
    results.forEach((result, i) => {
      if (result.status === 'fulfilled') {
        perYear.push(result.value)
      } else {
        console.warn(`[Immich] Search for year ${years[i]} failed:`, result.reason)
        failures.push(result.reason)
      }
    })
    // Show what was found; fail only when every year failed
    if (failures.length > 0 && perYear.length === 0) throw failures[0]
    if (failures.length > 0) new Notice('Immich: nie udało się pobrać części lat')

    // The window is widened by a day on each side, so pick the exact day by wall-clock time
    const seen = new Set<string>()
    const picked: { asset: ImmichAsset, taken: moment.Moment }[] = []
    for (const asset of perYear.flat()) {
      if (seen.has(asset.id)) continue
      const taken = takenAt(asset)
      if (taken?.isValid() && taken.month() + 1 === day.month && taken.date() === day.day) {
        seen.add(asset.id)
        picked.push({ asset, taken })
      }
    }
    // Newest first, as groupByYear expects
    picked.sort((a, b) => b.taken.valueOf() - a.taken.valueOf())

    return { items: picked.map(p => this.convertImmichAsset(p.asset, usedBaseUrl)), usedBaseUrl, partial: failures.length > 0 }
  }

  convertImmichAsset(asset: ImmichAsset, baseUrl: string): ImmichMediaItem {
    // Without an offset, so moment() everywhere else reads it as the wall-clock time the photo was taken
    const taken = (takenAt(asset) || moment()).format('YYYY-MM-DDTHH:mm:ss')
    return {
      id: asset.id,
      description: '',
      productUrl: this.getWebUrl(asset.id),
      baseUrl,
      mimeType: 'image/jpeg',
      mediaMetadata: { creationTime: taken },
      filename: asset.originalFileName || `immich-${asset.id}.jpg`
    }
  }

  /**
   * Thumbnail bytes, fetched with the API key and the local/remote fallback
   */
  async getThumbnail(assetId: string, size: 'thumbnail' | 'preview' = 'thumbnail'): Promise<ArrayBuffer> {
    const { resp } = await this.requestRaw(`/api/assets/${assetId}/thumbnail?size=${size}`)
    return resp.arrayBuffer
  }

  /**
   * Link to the photo in the Immich web app. Uses the remote URL when set, because notes are read outside the home network too.
   */
  getWebUrl(assetId: string): string {
    const s = this.plugin.settings
    const base = s.immichRemoteUrl?.trim() || s.immichLocalUrl?.trim()
    return `${base}/photos/${assetId}`
  }
}
