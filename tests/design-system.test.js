const test = require('node:test');
const assert = require('node:assert/strict');
const design = require('../design-system.js');

test('реестр тем и обоев содержит только поддерживаемые варианты', () => {
  assert.deepEqual(Object.keys(design.COLOR_THEMES), ['classic', 'ocean', 'graphite', 'amber', 'sakura', 'emerald', 'sunset']);
  assert.deepEqual(Object.keys(design.WALLPAPERS), ['bobik', 'gorilla', 'hedgehog', 'raccoon', 'snake', 'dawn', 'depth', 'mist', 'ink', 'custom']);
  assert.deepEqual(design.MODES.light, {
    bg: '#FFFFFF', surface: '#F5F7FA', elevated: '#EDF0F4', text: '#0F172A',
    text2: '#5B6676', text3: '#626A79', accent: '#2F6BFF', glass: 'rgba(255,255,255,.82)'
  });
  assert.deepEqual(design.COLOR_THEMES.ocean, {
    name: 'Океан', accent: '#1F73A1', accentLift: '#7FCAE7', outgoing: ['#3675B2', '#0A7684'], tint: '#1F73A1'
  });
});

test('все цветовые темы сохраняют палитру сообщений из задания', () => {
  const expected = {
    ocean: ['#1F73A1', '#7FCAE7', '#3675B2', '#0A7684'],
    graphite: ['#5A6A80', '#B0C0D1', '#677689', '#465263'],
    amber: ['#A45E02', '#EABC73', '#A46305', '#8A3F15'],
    sakura: ['#AB4E6C', '#F7B7C1', '#AF516B', '#833A67'],
    emerald: ['#207B54', '#8CD7AF', '#1B825F', '#076262'],
    sunset: ['#B24F37', '#F2B493', '#B25720', '#A03B51']
  };
  for (const [id, values] of Object.entries(expected)) {
    const theme = design.COLOR_THEMES[id];
    assert.deepEqual([theme.accent, theme.accentLift, ...theme.outgoing], values, id);
    assert.equal(design.resolveTheme('light', id).accentText, theme.accent, `${id} uses its main accent in light mode`);
    assert.equal(design.resolveTheme('dark', id).accentText, theme.accentLift, `${id} uses its lifted accent in dark mode`);
  }
  assert.equal(design.resolveTheme('dark', 'midnight').theme, 'classic');
});

test('основные и вторичные подписи читаемы на всех темах и обоях', () => {
  for (const mode of Object.keys(design.MODES)) {
    for (const [themeId, theme] of Object.entries(design.COLOR_THEMES)) {
      const tokens = design.resolveTheme(mode, themeId);
      for (const [wallpaperId, wallpaper] of Object.entries(design.WALLPAPERS)) {
        const wallpaperGlassSurfaces = wallpaper[mode].map(color => design.mix(mode === 'light' ? tokens.bg : tokens.surface, color, .18));
        const surfaces = [tokens.bg, tokens.surface, tokens.elevated, ...wallpaperGlassSurfaces];
        for (const foreground of [tokens.text, tokens.text2, tokens.text3]) {
          const ratio = Math.min(...surfaces.map(surface => design.contrastRatio(foreground, surface)));
          assert.ok(ratio >= 4.5, `${mode}/${themeId}/${wallpaperId}: ${foreground} contrast ${ratio.toFixed(2)}:1`);
        }
        const accentSurface = mode === 'light' ? tokens.bg : tokens.surface;
        assert.ok(design.contrastRatio(tokens.accentText, accentSurface) >= 4.5,
          `${mode}/${themeId}/${wallpaperId}: accent text contrast failed`);
        if (mode === 'light' && themeId !== 'classic') assert.ok(design.contrastRatio(theme.accent, tokens.surface) >= 3,
          `${themeId}: accent icon contrast failed`);
        assert.ok(Math.min(...theme.outgoing.map(color => design.contrastRatio(tokens.outgoingText, color))) >= 4.5,
          `${mode}/${themeId}/${wallpaperId}: outgoing text contrast failed`);
        if (mode === 'light' && themeId !== 'classic') {
          assert.ok(design.contrastRatio('#FFFFFF', theme.accent) >= 4.5, `${themeId}: white button text contrast failed`);
        }
      }
    }
  }
});

test('обои без узора возвращают заданные двухрежимные градиенты', () => {
  const expected = {
    depth: {
      dark: 'linear-gradient(165deg,#091C2C 0%,#043247 55%,#034B58 100%)',
      light: 'linear-gradient(165deg,#E4F5FB 0%,#D0E9F4 55%,#BBDFE8 100%)'
    },
    dawn: {
      dark: 'linear-gradient(180deg,#1D1A3A 0%,#492352 38%,#72364F 72%,#8D5041 100%)',
      light: 'linear-gradient(180deg,#FFEFE0 0%,#FEDFE0 55%,#E8E0F9 100%)'
    },
    mist: {
      dark: 'linear-gradient(150deg,#1D2227 0%,#2A3138 55%,#3B444A 100%)',
      light: 'linear-gradient(150deg,#EFF2F6 0%,#DFE5EB 55%,#D1D9DF 100%)'
    },
    ink: {
      dark: 'linear-gradient(160deg,#080C1A 0%,#111533 55%,#261F52 100%)',
      light: 'linear-gradient(160deg,#ECEEF9 0%,#DADCF2 55%,#C5CCEC 100%)'
    }
  };
  for (const [id, modes] of Object.entries(expected)) {
    assert.equal(design.wallpaperTile(id, 'dark'), '', `${id} stays pattern-free`);
    for (const [mode, gradient] of Object.entries(modes)) assert.equal(design.wallpaperGradient(id, mode), gradient);
  }
});

test('узоры эмодзи повторяются одинаково и ограничивают плотность SVG', () => {
  for (const [id, wallpaper] of Object.entries(design.WALLPAPERS)) {
    if (!wallpaper.emoji.length) continue;
    const uri = design.wallpaperTile(id, 'dark', 4, wallpaper.intensity);
    assert.equal(uri, design.wallpaperTile(id, 'dark', 4, wallpaper.intensity));
    assert.match(uri, /^url\("data:image\/svg\+xml,/);
    assert.ok(uri.length < 12000, `${id} tile should remain small`);
    const svg = decodeURIComponent(uri.slice('url("data:image/svg+xml,'.length, -2));
    assert.ok((svg.match(/<text /g) || []).length > 11, `${id} tile should wrap edge motifs seamlessly`);
  }
});
