import { moment } from 'obsidian'
import { Moment } from 'moment'
import ImmichPlugin from './main'
import { ImmichMediaItem } from './photosApi'

export class ThumbnailImage extends Image {
  photoId: string
  baseUrl: string
  productUrl: string
  filename: string
  description?: string
  creationTime: Moment
}

/**
 * Items grouped by the year they were taken, newest year first
 */
export function groupByYear(items: ImmichMediaItem[]): [number, ImmichMediaItem[]][] {
  const byYear = new Map<number, ImmichMediaItem[]>()
  for (const item of items) {
    const year = moment(item.mediaMetadata.creationTime).year()
    byYear.set(year, [...(byYear.get(year) || []), item])
  }
  return Array.from(byYear.entries()).sort((a, b) => b[0] - a[0])
}

export function yearLabel(year: number): string {
  const yearsAgo = moment().year() - year
  return yearsAgo === 0 ? `${year} (ten rok)` : `${year} (${yearsAgo} lat temu)`
}

/**
 * Plain link to the photo in Immich. An image embed of an Immich URL would not render: Immich needs the API key.
 */
export function linkMarkdown(webUrl: string, taken: Moment): string {
  return `[📷 ${taken.format('YYYY-MM-DD HH:mm')}](${webUrl}) `
}

const placeholder = (text: string, fill: string, color: string) => 'data:image/svg+xml;base64,' + btoa(`
  <svg width="500" height="130" xmlns="http://www.w3.org/2000/svg">
    <rect width="500" height="130" fill="${fill}"/>
    <text x="250" y="70" text-anchor="middle" fill="${color}" font-family="Arial" font-size="14">${text}</text>
  </svg>
`)

export class GridView {
  plugin: ImmichPlugin
  containerEl: HTMLElement

  constructor(plugin: ImmichPlugin) {
    this.plugin = plugin
    this.containerEl = document.createElement('div')
    this.containerEl.classList.add('immich-fit-content')
  }

  /**
   * Append thumbnails to the grid; they show a placeholder at once and load in parallel
   */
  async appendThumbnails(thumbnails: ImmichMediaItem[], onclick: (event: MouseEvent) => void) {
    await Promise.all(thumbnails.map(async mediaItem => {
      const img = new ThumbnailImage()
      img.src = placeholder('Loading...', '#f0f0f0', '#666')
      img.photoId = mediaItem.id
      img.baseUrl = mediaItem.baseUrl
      img.productUrl = mediaItem.productUrl
      img.description = mediaItem.description
      img.creationTime = moment(mediaItem.mediaMetadata.creationTime)
      img.filename = img.creationTime.format(this.plugin.settings.filename)
      img.onclick = onclick
      img.classList.add('immich-grid-thumbnail')
      this.containerEl.appendChild(img)

      try {
        img.src = URL.createObjectURL(new Blob([await this.plugin.photosApi.getThumbnail(mediaItem.id)]))
      } catch (error) {
        console.error('[Immich] Failed to load image:', error)
        img.src = placeholder('Failed to load', '#ffebee', '#c62828')
      }
    }))
  }

  destroy() {
    this.containerEl.querySelectorAll('img').forEach(img => {
      if (img.src.startsWith('blob:')) URL.revokeObjectURL(img.src)
    })
  }
}
