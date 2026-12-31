// One drawing per message, 200 x 140. Only a message that fills
// the page has one; one inside a card is text alone. Each name is used in one
// place, so no illustration is ever seen twice (e2e/16-art.spec.ts checks
// it): a new one gets a new drawing here, never one of these again.
//
// Classes (styles/art.css): i ink, l sage, p peach, c card, e earth as a fill;
// z dashed. Fixed artwork, not user content, so it
// is safe to inject as markup.

export const DRAWINGS = {
  /** Two offices and a tree. */
  clientsEmpty: `<rect class="c" x="50" y="44" width="42" height="68" rx="5"/><rect class="e" x="92" y="62" width="34" height="50" rx="5"/><path d="M61 58h6M75 58h6M61 72h6M75 72h6M61 86h6M75 86h6M66 112v-12h10v12M102 76h14M102 88h14"/><g><path class="l" d="M150 56c14 0 19 12 13 21 5 10-4 18-13 17-9 1-18-7-13-17-6-9-1-21 13-21z"/></g><path d="M150 78v34M36 112h130"/>`,
  /** A building that is only an outline. */
  clientMissing: `<path class="z" d="M66 114V50l34-22 34 22v64"/><path d="M54 114h92"/><path d="M90 66c0-14 21-14 21 0 0 9-11 9-11 19M100 95v.5"/><path class="l" d="M140 114c-2-12 4-18 12-20 2 10-2 18-12 20z"/>`,
  /** Briefcase. */
  engagementsEmpty: `<path d="M84 48v-9a5 5 0 0 1 5-5h22a5 5 0 0 1 5 5v9"/><rect class="e" x="48" y="48" width="104" height="66" rx="10"/><path class="p" d="M48 58a10 10 0 0 1 10-10h84a10 10 0 0 1 10 10v12c-34 16-70 16-104 0z"/><rect class="c" x="92" y="72" width="16" height="17" rx="4"/>`,
  /** An open book with a leaf. */
  libraryEmpty: `<path class="c" d="M100 48c-16-12-36-12-56-6v64c20-6 40-6 56 6 16-12 36-12 56-6V42c-20-6-40-6-56 6z"/><path d="M100 48v64M58 60c10-2 20-1 28 3M58 76c10-2 20-1 28 3"/><g><path class="l" d="M114 90c-4-24 8-36 32-36 2 24-10 38-32 36z"/><path d="M114 90l20-22"/></g>`,
  /** A torn page. */
  libraryMissing: `<path class="c" d="M66 24h46l22 22v22l-13 9-11-9-12 11-12-10-11 9-9-8z"/><path d="M112 24v22h22M78 44h20"/><path class="p" d="M66 88l9 8 11-9 12 10 12-11 11 9 13-9v28a4 4 0 0 1-4 4H70a4 4 0 0 1-4-4z"/>`,
  /** Clipboard. */
  checklistsEmpty: `<rect class="e" x="62" y="28" width="76" height="90" rx="10"/><rect class="c" x="70" y="40" width="60" height="70" rx="5"/><path class="p" d="M86 22h28v14H86z"/><path d="M96 56h24M96 74h24M96 92h16"/><path d="M78 56l4 4 7-8M78 74l4 4 7-8"/><rect x="78" y="87" width="10" height="10" rx="3"/>`,
  /** Magnifier over a line of text. */
  searchPrompt: `<path d="M36 46h52M36 64h34M36 82h40M36 100h28"/><g><path class="e" d="M132 90l8-8 24 25a6 6 0 0 1-8 8z"/><circle class="p" cx="112" cy="62" r="30"/><circle class="c" cx="112" cy="62" r="21"/><path d="M101 60a11 11 0 0 1 9-9"/></g>`,
  /** Lantern in the dark. */
  searchNone: `<path d="M82 40a18 18 0 0 1 36 0"/><path class="e" d="M78 40h44l5 12H73z"/><path class="c" d="M76 52h48l5 48H71z"/><path class="e" d="M66 100h68v12H66z"/><path class="p" d="M100 94c-13-2-15-15-5-26 1 7 6 6 5-3 11 9 16 27 0 29z"/><path d="M50 66l-10-4M50 84l-11 3M150 66l10-4M150 84l11 3"/>`,
  /** Paper boat, adrift. */
  notFound: `<g><path class="c" d="M100 24l28 52H72z"/><path class="p" d="M100 24v52H72z"/><path class="e" d="M44 72l28 4h56l28-4-20 30H64z"/></g><path class="l" d="M28 104c12-9 24 9 36 0s24 9 36 0 24 9 36 0 24 9 36 0v14H28z"/><path d="M154 28c4-5 8-5 10 0 3-5 7-5 11 0"/>`,
} as const;

export type DrawingName = keyof typeof DRAWINGS;
