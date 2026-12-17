import {
  App,
  Editor,
  MarkdownView,
  Modal,
  Notice,
  moment
} from 'obsidian'
import { GridView, ThumbnailImage, groupByYear, yearLabel, linkMarkdown } from './renderer'
import ImmichPlugin from './main'
import { renderMarkdownTemplate } from './markdownTemplate'
import { ImmichMediaItem } from './photosApi'

/**
 * Large preview of gallery photos, loaded from Immich into memory only (nothing is saved to the vault)
 */
export class PhotoPreviewModal extends Modal {
  plugin: ImmichPlugin
  items: ImmichMediaItem[]
  index: number
  private blobUrl?: string
  private requestId = 0
  private closed = false
  private dateEl?: HTMLElement
  private counterEl?: HTMLElement
  private imgEl?: HTMLImageElement
  private prevBtn?: HTMLButtonElement
  private nextBtn?: HTMLButtonElement

  constructor (app: App, plugin: ImmichPlugin, items: ImmichMediaItem[], index: number) {
    super(app)
    this.plugin = plugin
    this.items = items
    this.index = Math.max(0, Math.min(index, items.length - 1))

    this.scope.register([], 'ArrowLeft', () => {
      this.navigate(-1)
      return false
    })
    this.scope.register([], 'ArrowRight', () => {
      this.navigate(1)
      return false
    })
  }

  onOpen () {
    this.closed = false
    this.modalEl.addClass('immich-preview-modal')
    if (this.items.length === 0) return

    this.titleEl.empty()
    this.titleEl.addClass('immich-preview-title')
    this.dateEl = this.titleEl.createSpan({ cls: 'immich-preview-date' })
    this.counterEl = this.titleEl.createSpan({
      cls: 'immich-preview-counter',
      attr: { 'aria-live': 'polite' }
    })

    const stage = this.contentEl.createDiv('immich-preview-stage')
    this.prevBtn = stage.createEl('button', {
      text: '‹',
      cls: 'immich-preview-nav immich-preview-prev',
      attr: { type: 'button', 'aria-label': 'Poprzednie zdjęcie' }
    })
    this.prevBtn.addEventListener('click', () => this.navigate(-1))

    const frame = stage.createDiv('immich-preview-frame')
    this.imgEl = frame.createEl('img', { cls: 'immich-preview-img', attr: { alt: 'Ładowanie...' } })

    this.nextBtn = stage.createEl('button', {
      text: '›',
      cls: 'immich-preview-nav immich-preview-next',
      attr: { type: 'button', 'aria-label': 'Następne zdjęcie' }
    })
    this.nextBtn.addEventListener('click', () => this.navigate(1))

    this.contentEl.createEl('button', { text: 'Otwórz w Immich', cls: 'mod-cta immich-preview-open' })
      .addEventListener('click', () => {
        const current = this.items[this.index]
        if (current) window.open(current.webUrl)
      })

    this.renderCurrent()
  }

  private navigate (delta: number) {
    const next = this.index + delta
    if (next < 0 || next >= this.items.length) return
    this.index = next
    this.renderCurrent()
  }

  private revokeBlobUrl () {
    if (this.blobUrl) {
      URL.revokeObjectURL(this.blobUrl)
      this.blobUrl = undefined
    }
  }

  private async renderCurrent () {
    const item = this.items[this.index]
    if (!item || !this.imgEl || !this.dateEl || !this.counterEl || !this.prevBtn || !this.nextBtn) return

    const reqId = ++this.requestId
    const formattedDate = moment(item.takenAt).format('YYYY-MM-DD HH:mm')
    this.dateEl.setText(formattedDate)
    this.counterEl.setText(`${this.index + 1} / ${this.items.length}`)
    this.prevBtn.disabled = this.index <= 0
    this.nextBtn.disabled = this.index >= this.items.length - 1

    this.imgEl.addClass('immich-preview-loading')

    try {
      const data = await this.plugin.photosApi.getThumbnail(item.id, 'preview')
      if (this.closed || reqId !== this.requestId) return
      const url = URL.createObjectURL(new Blob([data]))
      this.revokeBlobUrl()
      this.blobUrl = url
      this.imgEl.removeClass('immich-preview-loading')
      this.imgEl.alt = formattedDate
      this.imgEl.src = url
    } catch (e) {
      if (this.closed || reqId !== this.requestId) return
      console.error('[Immich] Preview error:', e)
      this.revokeBlobUrl()
      this.imgEl.removeAttribute('src')
      this.imgEl.removeClass('immich-preview-loading')
      this.imgEl.alt = 'Nie udało się wczytać podglądu: ' + (e as Error).message
    }
  }

  onClose () {
    this.closed = true
    this.requestId++
    this.revokeBlobUrl()
    this.titleEl.empty()
    this.contentEl.empty()
  }
}

export class InsertPhotoModal extends Modal {
  plugin: ImmichPlugin
  gridViews: GridView[] = []
  editor: Editor
  view: MarkdownView

  constructor (app: App, plugin: ImmichPlugin, editor: Editor, view: MarkdownView) {
    super(app)
    this.plugin = plugin
    this.editor = editor
    this.view = view
  }

  async onOpen () {
    const { contentEl, modalEl } = this
    modalEl.addClass('immich-modal-grid')

    contentEl.createEl('h2', { text: 'Immich' })
    const loaderContainer = contentEl.createDiv('immich-loader-container')
    loaderContainer.createDiv('immich-spinner')
    const statusEl = loaderContainer.createEl('p', { text: 'Ładowanie zdjęć z Immich...' })

    try {
      const filterDate = this.view.file ? this.plugin.getNoteDate(this.view.file) : undefined
      if (filterDate) statusEl.setText(`Ładowanie zdjęć z dnia ${filterDate}...`)

      const items = await this.plugin.photosApi.listRecentAssets(filterDate)
      loaderContainer.remove()

      if (items.length === 0) {
        contentEl.createEl('p', { text: 'Brak zdjęć do wyświetlenia. Dodaj zdjęcia w Immich i spróbuj ponownie.' })
        return
      }

      contentEl.createEl('p', { text: `Znaleziono ${items.length} zdjęć. Kliknij zdjęcie, aby wstawić do notatki:` })

      const loads: Promise<void>[] = []
      for (const [year, yearItems] of groupByYear(items)) {
        const yearSection = contentEl.createDiv('immich-year-section')
        yearSection.createEl('h3', { text: yearLabel(year), cls: 'immich-year-header' })

        const gridView = new GridView(this.plugin)
        this.gridViews.push(gridView)
        yearSection.createDiv('immich-grid-container').appendChild(gridView.containerEl)
        loads.push(gridView.appendThumbnails(yearItems, event => this.insertImageIntoEditor(event)))
      }
      await Promise.all(loads)
    } catch (error) {
      console.error('[Immich] Failed to load assets:', error)
      loaderContainer.remove()
      contentEl.createEl('p', { text: 'Błąd podczas ładowania zdjęć: ' + (error as Error).message })
    }
  }

  onClose () {
    this.gridViews.forEach(gridView => gridView.destroy())
  }

  /**
   * Folder for attachments of the current note, from Obsidian's "Default location for new attachments"
   */
  attachmentFolder (): string {
    // @ts-ignore - getConfig is internal Obsidian API
    const setting: string = this.app.vault.getConfig('attachmentFolderPath') || '/'
    const noteFolder = this.view.file?.parent?.path || ''
    let folder = setting
    if (setting === './') {
      folder = noteFolder
    } else if (setting.startsWith('./')) {
      folder = noteFolder + '/' + setting.substring(2)
    }
    return folder.replace(/^\/+/, '').replace(/\/+$/, '')
  }

  /**
   * Vault path for a new file that does not exist yet: name.jpg, name-1.jpg, name-2.jpg...
   */
  async availablePath (folder: string, filename: string): Promise<string> {
    const full = folder ? folder + '/' + filename : filename
    const dot = full.lastIndexOf('.')
    const [stem, ext] = dot > full.lastIndexOf('/') ? [full.slice(0, dot), full.slice(dot)] : [full, '']
    let path = full
    for (let i = 1; await this.app.vault.adapter.exists(path); i++) {
      path = `${stem}-${i}${ext}`
    }
    return path
  }

  /**
   * Insert the clicked photo: a locally saved thumbnail linking to Immich, or only a link to Immich
   */
  async insertImageIntoEditor (event: MouseEvent) {
    try {
      const thumbnailImage = <ThumbnailImage>event.target
      const s = this.plugin.settings
      const cursorPosition = this.editor.getCursor()

      let linkText: string
      if (s.downloadImages) {
        const folder = this.attachmentFolder()
        if (folder && !await this.app.vault.adapter.exists(folder)) {
          await this.app.vault.createFolder(folder)
        }
        const path = await this.availablePath(folder, thumbnailImage.filename)
        await this.app.vault.createBinary(path, await this.plugin.photosApi.getThumbnail(thumbnailImage.photoId))

        linkText = renderMarkdownTemplate(s.thumbnailMarkdown, {
          local_thumbnail_link: encodeURI(path),
          immich_photo_id: thumbnailImage.photoId,
          immich_photo_url: thumbnailImage.webUrl,
          immich_photo_desc: thumbnailImage.description || '',
          immich_base_url: thumbnailImage.baseUrl,
          taken_date: thumbnailImage.takenAt.format()
        })
      } else {
        linkText = linkMarkdown(thumbnailImage.webUrl, thumbnailImage.takenAt)
      }
      this.editor.replaceRange(linkText, cursorPosition)
      this.editor.setCursor({ line: cursorPosition.line, ch: cursorPosition.ch + linkText.length })
    } catch (e) {
      console.error('[Immich] Error inserting image:', e)
      new Notice('Błąd podczas wstawiania zdjęcia: ' + (e as Error).message)
    }
    this.close()
  }
}
