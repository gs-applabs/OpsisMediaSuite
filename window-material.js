'use strict';

// Windows 11 22H2+ only. Keep preference separate from the effective backdrop;
// failures and accessibility restrictions must never advertise transparent content.
function bindMaterial(win, theme, platform, release) {
  const contents=win.webContents;
  const supported=platform==='win32' && Number(String(release).split('.')[2])>=22621 &&
    typeof win.setBackgroundMaterial==='function';
  let preference='none',active='none',disposed=false,needsReset=false;
  function alive() { return !disposed&&!win.isDestroyed()&&!contents.isDestroyed(); }
  function opaque() {
    // Restore an opaque base even if disabling the OS material throws.
    let ok=true;
    try { win.setBackgroundColor('#0b0b14'); } catch { ok=false; }
    if(supported)try { win.setBackgroundMaterial('none'); } catch { ok=false; }
    active='none'; needsReset=!ok;
  }
  function publish(restricted) {
    if(!alive())return;
    try { contents.send('appearance:material',active,Boolean(restricted)); } catch {}
  }
  function refresh() {
    if(!alive())return;
    const restricted=Boolean(theme.shouldUseHighContrastColors||theme.prefersReducedTransparency||
      theme.shouldUseInvertedColorScheme||win.isFullScreen());
    const target=supported&&!restricted?preference:'none';
    if(target==='none') {
      if(active!=='none'||needsReset)opaque();
    } else if(active!==target||needsReset) {
      try {
        win.setBackgroundMaterial(target);
        win.setBackgroundColor('#00000000');
        active=target; needsReset=false;
      } catch { opaque(); }
    }
    publish(restricted||(preference!=='none'&&active==='none'));
  }
  function onRendererGone() {
    if(disposed||win.isDestroyed())return;
    // The restarted renderer begins opaque; it will request its saved preference again.
    opaque();
  }
  function close() {
    disposed=true;
    theme.removeListener('updated',refresh);
    win.removeListener('enter-full-screen',refresh);
    win.removeListener('leave-full-screen',refresh);
    contents.removeListener('render-process-gone',onRendererGone);
    contents.removeListener('did-finish-load',refresh);
  }
  theme.on('updated',refresh);
  win.on('enter-full-screen',refresh);
  win.on('leave-full-screen',refresh);
  contents.on('render-process-gone',onRendererGone);
  contents.on('did-finish-load',refresh);
  win.once('closed',close);
  return value=>{
    preference=value==='mica'||value==='acrylic'?value:'none';
    refresh();
  };
}
module.exports={bindMaterial};
