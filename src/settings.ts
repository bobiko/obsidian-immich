import { App, PluginSettingTab, Setting } from 'obsidian'
import ImmichPlugin from './main'

export interface ImmichSettings {
  // Immich connection
  immichLocalUrl: string; // e.g. http://192.168.1.10:2283
  immichRemoteUrl: string; // e.g. https://photos.example.com
  immichApiKey: string; // Immich API key (x-api-key)
  preferLocal: boolean; // try local first, fallback to remote
  downloadImages: boolean; // true = download, false = link only
  filename: string;
  thumbnailMarkdown: string;
}

export const DEFAULT_SETTINGS: ImmichSettings = {
  immichLocalUrl: '',
  immichRemoteUrl: '',
  immichApiKey: '',
  preferLocal: true,
  downloadImages: true,
  filename: 'YYYY-MM-DD[_immich_]HHmmss[.jpg]',
  thumbnailMarkdown: '[![]({{local_thumbnail_link}})]({{immich_photo_url}}) '
}

export class ImmichSettingTab extends PluginSettingTab {
  plugin: ImmichPlugin

  constructor(app: App, plugin: ImmichPlugin) {
    super(app, plugin)
    this.plugin = plugin
  }

  display(): void {
    const { containerEl } = this

    containerEl.empty()

    new Setting(containerEl)
      .setName('Immich')
      .setHeading()

    /*
     API Update Notice
     */
    new Setting(containerEl)
      .setDesc('Connect Obsidian to your Immich instance. You can provide both local and remote URLs – the plugin will try local first and fall back to remote on error.')
      .setClass('immich-api-notice')

    /*
     Limitations Notice
     */
    new Setting(containerEl)
      .setName('How it works')
      .setDesc('• Use the "Insert Immich Photo" command\n• Select a photo from the Immich asset list\n• Photo will be downloaded or linked (depending on settings)')
      .setClass('immich-limitations')

    new Setting(containerEl)
      .setName('Download images locally')
      .setDesc('Enabled: saves a thumbnail to the vault and inserts it with a link to Immich. Disabled: inserts only a text link to the photo in Immich (images from Immich cannot be embedded directly, they need the API key).')
      .addToggle(toggle => toggle
        .setValue(this.plugin.settings.downloadImages)
        .onChange(async (value) => {
          this.plugin.settings.downloadImages = value
          await this.plugin.saveSettings()
        }))

    /*
     Immich connection
     */
    new Setting(containerEl)
      .setName('Local URL (Immich)')
      .setDesc('E.g. http://192.168.1.10:2283 – used on home network')
      .addText(text => text
        .setPlaceholder('http://192.168.1.10:2283')
        .setValue(this.plugin.settings.immichLocalUrl)
        .onChange(async value => {
          this.plugin.settings.immichLocalUrl = value.trim().replace(/\/$/, '')
          await this.plugin.saveSettings()
        }))
    new Setting(containerEl)
      .setName('Remote URL (Immich)')
      .setDesc('E.g. https://photos.example.com – used outside local network')
      .addText(text => text
        .setPlaceholder('https://photos.example.com')
        .setValue(this.plugin.settings.immichRemoteUrl)
        .onChange(async value => {
          this.plugin.settings.immichRemoteUrl = value.trim().replace(/\/$/, '')
          await this.plugin.saveSettings()
        }))
    new Setting(containerEl)
      .setName('Prefer local URL')
      .setDesc('Try local URL first; fall back to remote on error')
      .addToggle(toggle => toggle
        .setValue(this.plugin.settings.preferLocal)
        .onChange(async value => {
          this.plugin.settings.preferLocal = value
          await this.plugin.saveSettings()
        }))
    new Setting(containerEl)
      .setName('Immich API Key')
      .setDesc('Create an API key in Immich (Profile → API Keys) and paste it here')
      .addText(text => text
        .setPlaceholder('immich_api_key')
        .setValue(this.plugin.settings.immichApiKey)
        .onChange(async value => {
          this.plugin.settings.immichApiKey = value.trim()
          await this.plugin.saveSettings()
        }))

    /*
     Thumbnail settings
     */

    new Setting(containerEl)
      .setName('Downloaded thumbnails')
      .setHeading()
      .setDesc('Used when "Download images locally" is on. Thumbnails are saved to the attachment folder set in Obsidian (Files and links → Default location for new attachments).')
    new Setting(containerEl)
      .setName('Image filename format')
      .addText(text => text
        .setPlaceholder(DEFAULT_SETTINGS.filename)
        .setValue(this.plugin.settings.filename)
        .onChange(async value => {
          this.plugin.settings.filename = value.trim()
          await this.plugin.saveSettings()
        }))
      .then(setting => {
        setting.descEl.appendText('This is the filename format used for saving thumbnail images. It must be in ')
        setting.descEl.createEl('a', {
          text: 'MomentJS format',
          href: 'https://momentjs.com/docs/#/displaying/format/'
        })
        setting.descEl.appendText('.')
        setting.descEl.createEl('br')
        setting.descEl.createEl('br')
        setting.descEl.appendText('The default value is')
        setting.descEl.createEl('br')
        setting.descEl.createEl('span', { cls: 'markdown-rendered' })
          .createEl('code', { text: 'YYYY-MM-DD[_immich_]HHmmss[.jpg]' })
        setting.descEl.createEl('br')
        setting.descEl.appendText('which will save thumbnails in a format like:')
        setting.descEl.createEl('br')
        setting.descEl.createEl('br')
        setting.descEl.appendText('2022-12-25_immich_182557.jpg')
        setting.descEl.createEl('br')
        setting.descEl.createEl('br')
        setting.descEl.appendText('The date used is the "photo taken" date from the photo\'s metadata rather than the current date/time.')
      })
    new Setting(containerEl)
      .setName('Inserted Markdown')
      .setDesc('This will be the text inserted when adding a thumbnail. You can use these variables:')
      .addTextArea(text => text
        .setPlaceholder(DEFAULT_SETTINGS.thumbnailMarkdown)
        .setValue(this.plugin.settings.thumbnailMarkdown)
        .onChange(async value => {
          this.plugin.settings.thumbnailMarkdown = value
          await this.plugin.saveSettings()
        }))
      .then(setting => {
        const ul = setting.descEl.createEl('ul')
        ul.createEl('li').setText('local_thumbnail_link - The path to the locally saved thumbnail image')
        ul.createEl('li').setText('immich_photo_url - Link to the photo in the Immich web app (remote URL if set)')
        ul.createEl('li').setText('immich_photo_desc - Always empty (kept so existing templates keep working)')
        ul.createEl('li').setText('taken_date - The date the photo was taken')
        ul.createEl('li').setText('immich_base_url - Advanced variable, Immich API base URL used')
        ul.createEl('li').setText('immich_photo_id - Advanced variable, Immich asset ID')
      })
  }
}
