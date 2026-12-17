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
import { handlebarParse } from './handlebars'
import { ImmichMediaItem } from './photosApi'

/**
 * Large preview of one photo, loaded from Immich into memory only (nothing is saved to the vault)
 */
export class PhotoPreviewModal extends Modal {
  plugin: ImmichPlugin
  item: ImmichMediaItem
  blobUrl?: string

  constructor(app: App, plugin: ImmichPlugin, item: ImmichMediaItem) {
    super(app)
    this.plugin = plugin
    this.item = item
  }

  async onOpen() {
    this.modalEl.addClass('immich-preview-modal')
    this.titleEl.setText(moment(this.item.mediaMetadata.creationTime).format('YYYY-MM-DD HH:mm'))
    const img = this.contentEl.createEl('img', { cls: 'immich-preview-img', attr: { alt: 'Ładowanie...' } })
    this.contentEl.createEl('button', { text: 'Otwórz w Immich', cls: 'mod-cta immich-preview-open' })
      .addEventListener('click', () => window.open(this.item.productUrl))
    try {
      this.blobUrl = URL.createObjectURL(new Blob([await this.plugin.photosApi.getThumbnail(this.item.id, 'preview')]))
      img.src = this.blobUrl
    } catch (e) {
      console.error('[Immich] Preview error:', e)
      img.alt = 'Nie udało się wczytać podglądu: ' + (e as Error).message
    }
  }

  onClose() {
    if (this.blobUrl) URL.revokeObjectURL(this.blobUrl)
    this.contentEl.empty()
  }
}

export class PhotosModal extends Modal {
  plugin: ImmichPlugin
  gridViews: GridView[] = []
  editor: Editor
  view: MarkdownView

  constructor(app: App, plugin: ImmichPlugin, editor: Editor, view: MarkdownView) {
    super(app)
    this.plugin = plugin
    this.editor = editor
    this.view = view
  }

  /**
   * Folder for attachments of the current note, from Obsidian's "Default location for new attachments"
   */
  attachmentFolder(): string {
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
  async availablePath(folder: string, filename: string): Promise<string> {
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
  async insertImageIntoEditor(event: MouseEvent) {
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

        linkText = handlebarParse(s.thumbnailMarkdown, {
          local_thumbnail_link: encodeURI(path),
          immich_photo_id: thumbnailImage.photoId,
          immich_photo_url: thumbnailImage.productUrl,
          immich_photo_desc: thumbnailImage.description || '',
          immich_base_url: thumbnailImage.baseUrl,
          taken_date: thumbnailImage.creationTime.format()
        })
      } else {
        linkText = linkMarkdown(thumbnailImage.productUrl, thumbnailImage.creationTime)
      }
      this.editor.replaceRange(linkText, cursorPosition)
      this.editor.setCursor({ line: cursorPosition.line, ch: cursorPosition.ch + linkText.length })
    } catch (e) {
      console.error('[Immich] Error inserting image:', e)
      new Notice('Błąd podczas wstawiania zdjęcia: ' + (e as Error).message)
    }
    this.close()
  }

  onClose() {
    this.gridViews.forEach(gridView => gridView.destroy())
  }
}

export class PickerModal extends PhotosModal {
  async onOpen() {
    const { contentEl, modalEl } = this
    modalEl.addClass('immich-modal-grid')

    contentEl.createEl('h2', { text: 'Immich' })
    const loaderContainer = contentEl.createDiv('immich-loader-container')
    loaderContainer.createDiv('immich-spinner')
    const statusEl = loaderContainer.createEl('p', { text: 'Ładowanie zdjęć z Immich...' })

    try {
      const filterDate = this.view.file ? this.plugin.getNoteDate(this.view.file) : undefined
      if (filterDate) statusEl.setText(`Ładowanie zdjęć z dnia ${filterDate}...`)

      const { items } = await this.plugin.photosApi.listRecentAssets(filterDate)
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
}
