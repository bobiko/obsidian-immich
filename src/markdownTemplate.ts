export interface MarkdownTemplate {
  local_thumbnail_link?: string;
  immich_photo_url?: string;
  immich_photo_id?: string;
  immich_photo_desc?: string;
  immich_base_url?: string;
  taken_date?: string
}

export function renderMarkdownTemplate (content: string, template: MarkdownTemplate) {
  for (const key of Object.keys(template) as Array<keyof MarkdownTemplate>) {
    // Function replacement, so "$" in a value is inserted literally
    content = content.replace(new RegExp(`\\{{\\s*${key}\\s*}\\}`, 'gi'), () => template[key] as string)
  }
  return content
}
