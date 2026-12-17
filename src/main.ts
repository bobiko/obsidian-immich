import { MarkdownView, Plugin, Editor, moment, TFile } from 'obsidian'
import PhotosApi from './photosApi'
import { ImmichSettingTab, ImmichSettings, DEFAULT_SETTINGS } from './settings'
import { InsertPhotoModal } from './photoModal'
import CodeblockProcessor from './codeblockProcessor'

export default class ImmichPlugin extends Plugin {
  settings: ImmichSettings
  photosApi: PhotosApi

  async onload () {
    await this.loadSettings()

    this.photosApi = new PhotosApi(this)

    this.addSettingTab(new ImmichSettingTab(this.app, this))

    // Immich memories codeblock: ```immichMemories```
    this.registerMarkdownCodeBlockProcessor('immichMemories', (source, el, context) => {
      const file = this.app.vault.getAbstractFileByPath(context.sourcePath)
      if (file instanceof TFile) {
        new CodeblockProcessor(this, el, file, context)
      }
    })

    this.addCommand({
      id: 'insert-immich-photo',
      name: 'Insert Immich Photo',
      editorCallback: (editor: Editor, view: MarkdownView) => {
        new InsertPhotoModal(this.app, this, editor, view).open()
      }
    })
  }

  async loadSettings () {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData())
  }

  async saveSettings () {
    await this.saveData(this.settings)
  }

  /**
   * Date of the note as YYYY-MM-DD: first front matter key (title, created, date) that starts with a date.
   * Undefined when none does, so callers fall back to today.
   */
  getNoteDate (file: TFile): string | undefined {
    const frontMatter = this.app.metadataCache.getFileCache(file)?.frontmatter
    for (const key of ['title', 'created', 'date']) {
      const value = frontMatter?.[key]
      if (value == null) continue
      // Accepts 2025-12-18, 2025-12-18 10:00, 2025-12-18T10:00:00
      const date = moment(String(value).slice(0, 10), 'YYYY-MM-DD', true)
      if (date.isValid()) return date.format('YYYY-MM-DD')
    }
  }
}
