const decode = (value: string): string =>
  value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, '');

/** Prefers <link>. A <guid> is often an internal ID, so it is used only when it is a web URL. */
export const extractRssLink = (itemXml: string): string => {
  for (const tag of ['link', 'guid']) {
    const match = itemXml.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'i'));
    const url = decode(match?.[1] ?? '');
    if (/^https?:\/\//i.test(url)) return url;
  }
  return '';
};
