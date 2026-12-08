"use strict";

// The curved inlays echo the transition between the two faces of the Visitme lock.
const visitmeGlyphs = {
  home: '<path d="M3.5 11.3 10.4 5a2.4 2.4 0 0 1 3.2 0l6.9 6.3v6.5a2.7 2.7 0 0 1-2.7 2.7H6.2a2.7 2.7 0 0 1-2.7-2.7Z"/><path class="icon-inlay" d="M9.3 20.2v-4.6a2.7 2.7 0 1 1 5.4 0v4.6Z"/>',
  calendar: '<rect x="3.6" y="5.4" width="16.8" height="15.2" rx="4"/><path d="M8.2 3.4v4M15.8 3.4v4M3.8 10.8a35 35 0 0 1 16.4 0"/><path class="icon-inlay" d="M10.3 15.6a1.7 1.7 0 1 1 3.4 0v1.9h-3.4Z"/>',
  box: '<path d="m10.1 3.7-5.7 2.9a2.3 2.3 0 0 0-1.3 2.1v6.7a2.3 2.3 0 0 0 1.3 2.1l6.5 3.3a2.4 2.4 0 0 0 2.2 0l6.5-3.3a2.3 2.3 0 0 0 1.3-2.1V8.7a2.3 2.3 0 0 0-1.3-2.1L13.9 3.7a4 4 0 0 0-3.8 0Z"/><path d="M3.4 7.8 12 12l8.6-4.2M12 12v8.8"/><path class="icon-inlay" d="m7.4 5 8.1 4 2.2-1.1-8.1-4Z"/>',
  users: '<rect x="3.7" y="5.3" width="16.6" height="13.5" rx="4"/><path d="M14.8 11.1h2.4m-2.4 3.5h2.4"/><circle class="icon-inlay" cx="9" cy="10.3" r="1.75"/><path class="icon-inlay" d="M6.5 15.5a2.5 2.5 0 0 1 5 0Z"/>',
  qr: '<path d="M3.3 10V7.2a3.9 3.9 0 0 1 3.9-3.9H10m4 0h2.8a3.9 3.9 0 0 1 3.9 3.9V10m0 4v2.8a3.9 3.9 0 0 1-3.9 3.9H14m-4 0H7.2a3.9 3.9 0 0 1-3.9-3.9V14"/><rect class="icon-inlay" x="7.4" y="7.4" width="3.3" height="3.3" rx=".8"/><rect class="icon-inlay" x="13.3" y="7.4" width="3.3" height="3.3" rx=".8"/><rect class="icon-inlay" x="7.4" y="13.3" width="3.3" height="3.3" rx=".8"/><path d="M13.7 13.7v2.8h2.8"/>',
  bell: '<path d="M5.7 11a6.3 6.3 0 1 1 12.6 0v2.3l1.4 2.2a1.3 1.3 0 0 1-1.1 2H5.4a1.3 1.3 0 0 1-1.1-2l1.4-2.2Z"/><path d="M9.8 20.1a2.7 2.7 0 0 0 4.4 0"/><path class="icon-inlay" d="M9.2 10.4a2.8 2.8 0 1 1 5.6 0v.8H9.2Z"/>',
  chat: '<path d="M20.4 11.3a8.4 8.4 0 0 1-8.4 8.4H4.2l1.4-3.3a8.4 8.4 0 1 1 14.8-5.1Z"/><path d="M8.6 10.4h6.8"/><path class="icon-accent-line" d="M8.6 13.4h4"/>',
  check: '<rect x="4.2" y="3.7" width="15.6" height="16.6" rx="7.8"/><path class="icon-accent-line" d="m8.6 12 2.2 2.2 4.6-4.6"/>',
  chevron: '<path d="m10 6.5 4.6 4.6a1.3 1.3 0 0 1 0 1.8L10 17.5"/>',
  down: '<path d="m6.5 10 4.6 4.6a1.3 1.3 0 0 0 1.8 0l4.6-4.6"/>',
  arrow: '<path d="M4.7 12h14.6m-5.4-5.4 4.5 4.5a1.3 1.3 0 0 1 0 1.8l-4.5 4.5"/>',
  close: '<path d="m6.8 6.8 10.4 10.4m0-10.4L6.8 17.2"/>',
};

const systemGlyphs = {
  signal: '<path stroke-width="2.4" d="M4 19v-3m5 3v-6m5 6v-9m5 9V7"/>',
  wifi: '<path d="M2 9a16 16 0 0 1 20 0M5 13a11 11 0 0 1 14 0m-11 4a6 6 0 0 1 8 0m-4 3h.01"/>',
  battery: '<rect x="2" y="6" width="17" height="12" rx="3"/><path d="M22 10v4"/><rect x="5" y="9" width="11" height="6" rx="1" fill="currentColor" stroke="none"/>',
};

function icon(name) {
  const drawing = visitmeGlyphs[name] ?? systemGlyphs[name];
  return `<svg class="icon-${name}" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${drawing}</svg>`;
}
