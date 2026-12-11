const ICONS = {
  check: '<path d="M3.4 8.4 6.6 11.6 12.6 4.6"/>',
  pencil: '<path d="M10.3 2.7a1.6 1.6 0 0 1 2.3 0l.7.7a1.6 1.6 0 0 1 0 2.3l-6.8 6.8-3.4.5.5-3.4z"/>',
  skip: '<path d="M3.6 3.8 9 8l-5.4 4.2z"/><path d="M12.2 3.8v8.4"/>',
  left: '<path d="M10 3.5 5.5 8l4.5 4.5"/>',
  right: '<path d="M6 3.5 10.5 8 6 12.5"/>',
  up: '<path d="M3.5 10 8 5.5l4.5 4.5"/>',
  down: '<path d="M3.5 6 8 10.5 12.5 6"/>',
  list: '<path d="M6 4h7.5M6 8h7.5M6 12h7.5"/><path d="M2.6 4h.01M2.6 8h.01M2.6 12h.01" stroke-width="2.4"/>',
  alert: '<path d="M8 2.2 14.3 13H1.7z"/><path d="M8 6.4v3"/><path d="M8 11.3h.01" stroke-width="2.3"/>',
  locate: '<circle cx="8" cy="8" r="4.3"/><circle cx="8" cy="8" r="1.1" fill="currentColor"/><path d="M8 1.2v2.3M8 12.5v2.3M1.2 8h2.3M12.5 8h2.3"/>',
  copy: '<rect x="5.5" y="5.5" width="8" height="8" rx="1.6"/><path d="M10.5 5.5V4A1.5 1.5 0 0 0 9 2.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5"/>',
  send: '<path d="M14 2 7.2 8.8"/><path d="M14 2 9.6 14l-2.4-5.2L2 6.4z"/>',
  route: '<path d="M2.5 8h8"/><path d="M7.4 4.8 10.6 8l-3.2 3.2"/><path d="M13.5 3v10"/>',
  restart: '<path d="M2.8 8a5.2 5.2 0 1 0 1.6-3.8"/><path d="M2.6 2.2v3.1h3.1"/>',
  image: '<rect x="2" y="3" width="12" height="10" rx="1.8"/><path d="m2.6 11 3.4-3.4 3 3 2-2 2.4 2.4"/><circle cx="10.6" cy="6" r=".9"/>',
  chevron: '<path d="M6 3.5 10.5 8 6 12.5"/>',
  arrowUp: '<path d="M8 13V3.5"/><path d="M4 7.5 8 3.5l4 4"/>',
  arrowDown: '<path d="M8 3v9.5"/><path d="M4 8.5l4 4 4-4"/>',
  search: '<circle cx="7" cy="7" r="4.4"/><path d="m10.4 10.4 3.1 3.1"/>',
  close: '<path d="M4.2 4.2 11.8 11.8M11.8 4.2 4.2 11.8"/>',
} as const;

export type IconName = keyof typeof ICONS;

export const icon = (n: IconName, s = 16, sw = 1.6) =>
  `<svg class="itr-i" viewBox="0 0 16 16" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;

// The Iterator mark: two finished steps and a tick, cut out of a tile. One
// colour (currentColor), so it takes the accent, or green when done.
let markN = 0;
export const brandMark = (cls = '') => {
  const id = `itr-mark-${++markN}`;
  return `<span class="itr-mark ${cls}" aria-hidden="true"><svg viewBox="0 0 100 100"><mask id="${id}"><rect width="100" height="100" fill="#fff"/><g stroke="#000" stroke-width="9.14" fill="none"><path d="M13 60.5H25M34.5 60.5H46.5"/><path d="M55.5 50.5 65.5 60.5 87 35.5"/></g></mask><rect width="100" height="100" rx="17.86" fill="currentColor" mask="url(#${id})"/></svg></span>`;
};
