const test = require('node:test');
const assert = require('node:assert/strict');
const design = require('../design-system.js');

test('design registries cover all requested color themes and wallpaper presets', () => {
  assert.equal(design.MODES.dark.bg, '#263744');
  assert.equal(design.MODES.light.bg, '#F2F7FA');
  assert.equal(design.MODES.dark.glass, 'rgba(255,255,255,.07)');
  assert.deepEqual(Object.keys(design.COLOR_THEMES), ['classic', 'ocean', 'graphite', 'amber', 'sakura', 'emerald', 'sunset', 'midnight']);
  assert.deepEqual(Object.keys(design.WALLPAPERS), ['bobik', 'gorilla', 'hedgehog', 'raccoon', 'snake', 'dawn', 'depth', 'mist', 'ink', 'custom']);
  for (const wallpaper of Object.values(design.WALLPAPERS)) {
    assert.ok(wallpaper.dark.length === 2 && wallpaper.light.length === 2);
  }
});

test('foreground, secondary, accent, and outgoing text meet 4.5:1 in every mode/theme/wallpaper combination', () => {
  for (const mode of Object.keys(design.MODES)) {
    for (const [themeId, theme] of Object.entries(design.COLOR_THEMES)) {
      const tokens = design.resolveTheme(mode, themeId);
      for (const [wallpaperId, wallpaper] of Object.entries(design.WALLPAPERS)) {
        const gradient = wallpaper[mode];
        const surfaces = [tokens.bg, tokens.surface, tokens.elevated, ...gradient];
        for (const foreground of [tokens.text, tokens.text2, tokens.text3, tokens.accentText]) {
          const ratio = Math.min(...surfaces.map(surface => design.contrastRatio(foreground, surface)));
          assert.ok(ratio >= 4.5, `${mode}/${themeId}/${wallpaperId}: ${foreground} contrast ${ratio.toFixed(2)}:1`);
        }
        const outgoing = design.bestContrastText(theme.outgoing);
        assert.ok(Math.min(...theme.outgoing.map(color => design.contrastRatio(outgoing, color))) >= 4.5,
          `${mode}/${themeId}/${wallpaperId}: outgoing text contrast failed`);
      }
    }
  }
});

test('wallpaper tiles are deterministic, repeated SVGs with bounded DPR and pattern intensity', () => {
  for (const [id, wallpaper] of Object.entries(design.WALLPAPERS)) {
    if (!wallpaper.emoji.length) continue;
    const uri = design.wallpaperTile(id, 'dark', 4, wallpaper.intensity);
    assert.equal(uri, design.wallpaperTile(id, 'dark', 4, wallpaper.intensity));
    assert.match(uri, /^url\("data:image\/svg\+xml,/);
    assert.ok(uri.length < 12000, `${id} tile should remain small`);
    const svg = decodeURIComponent(uri.slice('url("data:image/svg+xml,'.length, -2));
    assert.ok((svg.match(/<text /g) || []).length > 11, `${id} tile should wrap edge motifs seamlessly`);
  }
  assert.equal(design.wallpaperTile('dawn', 'dark'), '');
});
