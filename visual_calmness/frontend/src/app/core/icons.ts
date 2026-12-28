const P = 'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"';
const ICON: Record<string, string> = {
  dept: '<path d="M3 14V3h6v11M9 7h4v7M5 5.5h2M5 8.5h2M5 11.5h2M2 14h12"/>',
  employee: '<circle cx="8" cy="5" r="3"/><path d="M2.5 14c.8-3 3-4.5 5.5-4.5s4.7 1.5 5.5 4.5"/>',
  project: '<path d="M3.5 14V2M3.5 2.5h9l-2 3 2 3h-9"/>',
  epic: '<path d="M8 1.5 14.5 8 8 14.5 1.5 8z"/>',
  product: '<path d="M8 1.5 14 4.5v7L8 14.5 2 11.5v-7zM2 4.5l6 3 6-3M8 7.5v7"/>',
  component: '<path d="M5 2h6l3 6-3 6H5L2 8z"/>',
  domain: '<path d="M2 3h4c1.2 0 2 .7 2 1.8V14c0-.8-.7-1.3-1.6-1.3H2zM14 3h-4c-1.2 0-2 .7-2 1.8V14c0-.8.7-1.3 1.6-1.3H14z"/>',
  env: '<ellipse cx="8" cy="4" rx="5" ry="2"/><path d="M3 4v8c0 1.1 2.2 2 5 2s5-.9 5-2V4M3 8c0 1.1 2.2 2 5 2s5-.9 5-2"/>',
  client: '<path d="M2 5h12v8.5H2zM6 5V3h4v2M2 9h12"/>',
};

export const svgIcon = (type: string) => `<svg viewBox="0 0 16 16" ${P}>${ICON[type] ?? '<circle cx="8" cy="8" r="5"/>'}</svg>`;

export const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
