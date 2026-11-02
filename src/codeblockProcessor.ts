import { moment, TFile, MarkdownView, MarkdownPostProcessorContext, MarkdownRenderChild } from 'obsidian'
import ImmichPlugin from './main'
import { ImmichMediaItem } from './photosApi'
import { groupByYear, yearLabel, linkMarkdown } from './renderer'

export default class CodeblockProcessor {
  plugin: ImmichPlugin
  parentEl: HTMLElement
  note: TFile
  blobUrls: string[] = []

  constructor(plugin: ImmichPlugin, parentEl: HTMLElement, file: TFile, ctx: MarkdownPostProcessorContext) {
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
  async loadImmichMemories() {
    const loadingEl = this.parentEl.createEl('div', { cls: 'immich-codeblock-loading' })
    loadingEl.createEl('p', { text: 'Ładowanie wspomnień z Immich...' })

    try {
      const { items } = await this.plugin.photosApi.listRecentAssets(this.plugin.getNoteDate(this.note))
      loadingEl.remove()

      if (items.length === 0) {
        this.parentEl.createEl('p', { text: 'Brak zdjęć z tego dnia', cls: 'immich-codeblock-empty' })
        return
      }

      const loads: Promise<void>[] = []
      for (const [year, yearItems] of groupByYear(items)) {
        const yearSection = this.parentEl.createDiv('immich-year-section')
        yearSection.createEl('h4', { text: yearLabel(year), cls: 'immich-year-header' })
        const gridDiv = yearSection.createDiv('immich-codeblock-grid')
        for (const item of yearItems) {
          const img = gridDiv.createDiv('immich-codeblock-img-wrapper').createEl('img', { cls: 'immich-codeblock-img' })
          loads.push(this.loadThumbnail(img, item))
        }
      }
      await Promise.all(loads)
    } catch (error) {
      loadingEl.remove()
      this.parentEl.createEl('p', { text: 'Błąd podczas ładowania wspomnień: ' + (error as Error).message, cls: 'immich-codeblock-error' })
      console.error('[Immich] Error loading memories:', error)
    }
  }

  async loadThumbnail(img: HTMLImageElement, item: ImmichMediaItem) {
    try {
      const blobUrl = URL.createObjectURL(new Blob([await this.plugin.photosApi.getThumbnail(item.id)]))
      this.blobUrls.push(blobUrl)
      img.src = blobUrl
      img.style.cursor = 'pointer'
      img.onclick = () => {
        const editor = this.plugin.app.workspace.getActiveViewOfType(MarkdownView)?.editor
        if (editor) {
          const pos = editor.getCursor()
          const md = linkMarkdown(item.productUrl, moment(item.mediaMetadata.creationTime))
          editor.replaceRange(md, pos)
          editor.setCursor({ line: pos.line, ch: pos.ch + md.length })
        }
      }
    } catch (e) {
      console.error('[Immich] Thumbnail error:', e)
      img.alt = 'Błąd miniatury'
    }
  }
}
