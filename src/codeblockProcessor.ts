import { TFile, MarkdownPostProcessorContext, MarkdownRenderChild } from 'obsidian'
import ImmichPlugin from './main'
import { ImmichMediaItem } from './photosApi'
import { groupByYear, yearLabel } from './renderer'
import { PhotoPreviewModal } from './photoModal'

export default class CodeblockProcessor {
  plugin: ImmichPlugin
  parentEl: HTMLElement
  note: TFile
  blobUrls: string[] = []

  constructor (plugin: ImmichPlugin, parentEl: HTMLElement, file: TFile, ctx: MarkdownPostProcessorContext) {
    this.plugin = plugin
    this.parentEl = parentEl
    this.note = file

    // Codeblocks re-render on every edit; free the thumbnails of the old render
    const child = new MarkdownRenderChild(parentEl)
    child.register(() => this.blobUrls.forEach(url => URL.revokeObjectURL(url)))
    ctx.addChild(child)

    this.loadImmichMemories()
  }

  /**
   * Load and render Immich memories for the note's date (front matter), otherwise today's date.
   */
  async loadImmichMemories () {
    const loadingEl = this.parentEl.createEl('div', { cls: 'immich-codeblock-loading' })
    loadingEl.createEl('p', { text: 'Ładowanie wspomnień z Immich...' })

    try {
      const items = await this.plugin.photosApi.listRecentAssets(this.plugin.getNoteDate(this.note))
      loadingEl.remove()

      if (items.length === 0) {
        this.parentEl.createEl('p', { text: 'Brak zdjęć z tego dnia', cls: 'immich-codeblock-empty' })
        return
      }

      const groups = groupByYear(items)
      const orderedItems = groups.flatMap(([, yearItems]) => yearItems)
      const loads: Promise<void>[] = []
      let index = 0
      for (const [year, yearItems] of groups) {
        const yearSection = this.parentEl.createDiv('immich-year-section')
        yearSection.createEl('h4', { text: yearLabel(year), cls: 'immich-year-header' })
        const gridDiv = yearSection.createDiv('immich-codeblock-grid')
        for (let i = 0; i < yearItems.length; i++) {
          const itemIndex = index++
          const img = gridDiv.createDiv('immich-codeblock-img-wrapper').createEl('img', { cls: 'immich-codeblock-img' })
          loads.push(this.loadThumbnail(img, orderedItems, itemIndex))
        }
      }
      await Promise.all(loads)
    } catch (error) {
      loadingEl.remove()
      this.parentEl.createEl('p', { text: 'Błąd podczas ładowania wspomnień: ' + (error as Error).message, cls: 'immich-codeblock-error' })
      console.error('[Immich] Error loading memories:', error)
    }
  }

  async loadThumbnail (img: HTMLImageElement, items: ImmichMediaItem[], index: number) {
    const item = items[index]
    try {
      const blobUrl = URL.createObjectURL(new Blob([await this.plugin.photosApi.getThumbnail(item.id)]))
      this.blobUrls.push(blobUrl)
      img.src = blobUrl
      img.style.cursor = 'pointer'
      img.onclick = () => new PhotoPreviewModal(this.plugin.app, this.plugin, items, index).open()
    } catch (e) {
      console.error('[Immich] Thumbnail error:', e)
      img.alt = 'Błąd miniatury'
    }
  }
}
