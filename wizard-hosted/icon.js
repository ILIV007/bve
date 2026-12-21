// Vector tab icon — a diving mask drawn as plain SVG paths.
// Deliberately NOT an emoji inside <text>: browsers render favicons with the
// system UI font, which usually has no emoji glyph at that size, so an emoji
// favicon shows up blank or as a tofu box. Paths always render.
export const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="diving mask"><rect width="64" height="64" rx="14" fill="#ff6b4a"/><rect x="10" y="25" width="44" height="23" rx="11.5" fill="none" stroke="#fff" stroke-width="4.5"/><path d="M10 36.5H4M54 36.5h6" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/><circle cx="22" cy="36.5" r="5.5" fill="#fff"/><circle cx="42" cy="36.5" r="5.5" fill="#fff"/></svg>`;
