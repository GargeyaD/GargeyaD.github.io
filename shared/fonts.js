// Curated Google Fonts catalog. Weights are deliberately conservative: an invalid weight makes Google's CSS API
// reject the whole request, so each family is requested in its own <link>.
export const FONT_CATALOG = [
  { name: 'Archivo Black', cat: 'sans-serif', weights: [400] },
  { name: 'Space Grotesk', cat: 'sans-serif', weights: [400, 500, 600, 700] },
  { name: 'Inter', cat: 'sans-serif', weights: [400, 500, 600, 700, 800, 900] },
  { name: 'Poppins', cat: 'sans-serif', weights: [400, 500, 600, 700] },
  { name: 'Roboto', cat: 'sans-serif', weights: [400, 500, 700] },
  { name: 'Montserrat', cat: 'sans-serif', weights: [400, 500, 600, 700] },
  { name: 'DM Sans', cat: 'sans-serif', weights: [400, 500, 700] },
  { name: 'Manrope', cat: 'sans-serif', weights: [400, 500, 600, 700] },
  { name: 'Sora', cat: 'sans-serif', weights: [400, 600, 700] },
  { name: 'Outfit', cat: 'sans-serif', weights: [400, 500, 600, 700] },
  { name: 'Work Sans', cat: 'sans-serif', weights: [400, 500, 600, 700] },
  { name: 'Rubik', cat: 'sans-serif', weights: [400, 500, 600, 700] },
  { name: 'Barlow', cat: 'sans-serif', weights: [400, 500, 600, 700] },
  { name: 'IBM Plex Sans', cat: 'sans-serif', weights: [400, 500, 600, 700] },
  { name: 'Oswald', cat: 'sans-serif', weights: [400, 500, 600, 700] },
  { name: 'Bebas Neue', cat: 'sans-serif', weights: [400] },
  { name: 'Anton', cat: 'sans-serif', weights: [400] },
  { name: 'Orbitron', cat: 'sans-serif', weights: [400, 500, 600, 700] },
  { name: 'Rajdhani', cat: 'sans-serif', weights: [400, 500, 600, 700] },
  { name: 'Russo One', cat: 'sans-serif', weights: [400] },
  { name: 'Audiowide', cat: 'sans-serif', weights: [400] },
  { name: 'Bungee', cat: 'sans-serif', weights: [400] },
  { name: 'Press Start 2P', cat: 'monospace', weights: [400] },
  { name: 'Playfair Display', cat: 'serif', weights: [400, 500, 600, 700] },
  { name: 'Lora', cat: 'serif', weights: [400, 500, 600, 700] },
  { name: 'Merriweather', cat: 'serif', weights: [400, 700] },
  { name: 'DM Serif Display', cat: 'serif', weights: [400] },
  { name: 'JetBrains Mono', cat: 'monospace', weights: [400, 500, 700] },
  { name: 'Fira Code', cat: 'monospace', weights: [400, 500, 700] },
  { name: 'Space Mono', cat: 'monospace', weights: [400, 700] },
  { name: 'Share Tech Mono', cat: 'monospace', weights: [400] },
];

const byName = new Map(FONT_CATALOG.map((f) => [f.name, f]));
export const isCatalogFont = (n) => byName.has(n);

export function fontStack(family, customFonts = []) {
  if (!family) return 'sans-serif';
  const cat = byName.get(family)?.cat || 'sans-serif';
  const safe = String(family).replace(/['"\;{}<>]/g, '');
  return `'${safe}',${cat}`;
}

/** Families used by the theme (display, body, extras), without custom (uploaded) ones. */
export function themeFamilies(theme) {
  const all = [theme.fonts.display, theme.fonts.body, ...(theme.extraFonts || [])];
  const custom = new Set((theme.customFonts || []).map((f) => f.family));
  return [...new Set(all)].filter((f) => f && !custom.has(f));
}

export function googleFontUrls(theme) {
  return themeFamilies(theme)
    .filter((f) => byName.has(f))
    .map((f) => {
      const e = byName.get(f);
      const fam = f.replace(/ /g, '+');
      const w = e.weights.length > 1 || e.weights[0] !== 400 ? `:wght@${e.weights.join(';')}` : '';
      return `https://fonts.googleapis.com/css2?family=${fam}${w}&display=swap`;
    });
}
