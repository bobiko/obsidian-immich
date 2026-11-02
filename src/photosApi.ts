import { moment, requestUrl, RequestUrlResponse } from 'obsidian'
import ImmichPlugin from './main'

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

export default class PhotosApi {
  plugin: ImmichPlugin
  // Last base URL that answered, tried first so a dead local URL does not slow every request
  lastWorkingUrl?: string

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
   * List assets for a specific date using memories endpoint
   * Filters by localDateTime to get photos from that date across multiple years
   */
  async listRecentAssets(targetDate?: string): Promise<{ items: ImmichMediaItem[], usedBaseUrl: string }> {
    const dateToFetch = targetDate || moment().format('YYYY-MM-DD')
    const { data, usedBaseUrl } = await this.request<any>(`/api/memories?for=${dateToFetch}`)

    // Response is array of memory objects, each with assets array
    const assetList: ImmichAsset[] = []
    if (Array.isArray(data)) {
      for (const memory of data) {
        if (Array.isArray(memory.assets)) {
          assetList.push(...memory.assets)
        }
      }
    }

    // Only photos from this month/day (any year)
    const target = moment(dateToFetch, 'YYYY-MM-DD')
    const filtered = assetList.filter(asset => {
      const taken = takenAt(asset)
      return taken?.isValid() && taken.month() === target.month() && taken.date() === target.date()
    })

    return { items: filtered.map(a => this.convertImmichAsset(a, usedBaseUrl)), usedBaseUrl }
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
