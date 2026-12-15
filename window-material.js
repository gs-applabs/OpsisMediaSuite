'use strict';

// System backdrop is available starting with Windows 11 22H2. The renderer
// remains opaque until the window accepts the requested material.
function bindMaterial(win, theme, platform, release) {
  const supported = platform === 'win32' && Number(release.split('.')[2]) >= 22621 &&
    typeof win.setBackgroundMaterial === 'function';
  let preference = 'none';
  let active = 'none';
  function refresh() {
    if (win.isDestroyed() || win.webContents.isDestroyed()) return;
    const restricted = theme.shouldUseHighContrastColors || theme.prefersReducedTransparency ||
      theme.shouldUseInvertedColorScheme || win.isFullScreen();
    const next = restricted ? 'none' : preference;
    const target = supported ? next : 'none';
    if (active !== target) {
      try {
        win.setBackgroundMaterial(target);
        win.setBackgroundColor(target === 'none' ? '#0b0b14' : '#00000000');
        active = target;
      } catch {
        active = 'none';
        try { win.setBackgroundMaterial('none'); } catch {}
        try { win.setBackgroundColor('#0b0b14'); } catch {}
      }
    }
    win.webContents.send('appearance:material', active, Boolean(restricted));
  }
  theme.on('updated', refresh);
  win.on('enter-full-screen', refresh);
  win.on('leave-full-screen', refresh);
  win.once('closed', () => theme.removeListener('updated', refresh));
  return value => {
    preference = value === 'mica' || value === 'acrylic' ? value : 'none';
    refresh();
  };
}
module.exports = { bindMaterial };
