"""Chromium component checks, without Electron IPC. Requires Playwright and Chromium."""
from pathlib import Path
import re, os,sys
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]/'renderer'
js=(root/'app.js').read_text()
css=(root/'themes.css').read_text()
skins=['midnight']+re.findall(r'^:root\[data-theme="([^"]+)"\] \{',css,re.M)
assert len(skins)==20,skins
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
 p=b.new_page()
 p.goto((root/'index.html').as_uri(),wait_until='domcontentloaded')
 p.evaluate("""() => {
 const panel=document.createElement('main'); panel.className='panel';
 panel.append(document.querySelector('#miniBarVis'),document.querySelector('.visualizer-tabs'),document.querySelector('#visPickerGrid'),document.querySelector('#visualizerWrap'));
 panel.querySelector('#miniBarVis').hidden=true; document.body.replaceChildren(panel); document.body.style.padding='18px';
 }""")
 code=js[js.index('const VIS_MODES ='):js.index('function resizeCanvas()')]
 p.evaluate("() => {const els={visualizer:document.querySelector('#visualizer')},OpsisFeatureGuide={setIfChanged(){}};"+code+"}")
 p.locator('#btnVisPicker').click()
 cards=p.locator('.vis-picker-card')
 assert cards.count()==21
 cards.first.focus()
 p.keyboard.press('End');p.keyboard.press('Enter')
 assert cards.last.get_attribute('aria-pressed')=='true'
 p.keyboard.press('Home');p.keyboard.press('ArrowRight');p.keyboard.press('Enter')
 assert cards.nth(1).get_attribute('aria-pressed')=='true'
 assert p.locator('.vis-picker-card[aria-pressed=true]').count()==1
 p.keyboard.press('Escape')
 assert p.locator('#btnVisPicker:focus[aria-expanded=false]').count()==1
 p.locator('#btnVisPicker').click()
 for width in (360,768,1280):
  p.set_viewport_size(dict(width=width,height=740))
  for lang in 'en fr de es it pt ru tr pl nl sv da no fi cs sk hu ro uk el'.split():
   assert p.evaluate('''lang=>{document.documentElement.lang=lang;document.dispatchEvent(new Event('waveframe:language-changed'));return [...document.querySelectorAll('.vis-picker-card')].every(c=>c.textContent.trim() && c.scrollWidth<=c.clientWidth+1)}''',lang),lang
  for skin in skins:
   assert p.evaluate("""skin=>{document.documentElement.dataset.theme=skin;const grid=document.querySelector('#visPickerGrid');return grid.clientWidth>0 && grid.scrollWidth<=grid.clientWidth+1 && grid.getBoundingClientRect().right<=innerWidth+1}""",skin),(skin,width)
 if len(sys.argv)>1:
  p.set_viewport_size(dict(width=920,height=720))
  p.evaluate("document.documentElement.dataset.theme='midnight';document.activeElement.blur()")
  p.locator('#visPickerGrid').screenshot(path=sys.argv[1])
 p.emulate_media(forced_colors='active',reduced_motion='reduce')
 assert cards.nth(1).evaluate("c=>getComputedStyle(c).outlineStyle==='solid'")
 p.emulate_media(forced_colors='none',reduced_motion='reduce')
 for skin in skins:
  assert p.evaluate("""skin=>{
   document.documentElement.dataset.theme=skin;
   const control=document.createElement('button');
   control.className='switch'; document.body.append(control);
   const off=getComputedStyle(control).backgroundColor;
   control.classList.add('active');
   control.getAnimations().forEach(a=>a.finish()); const on=getComputedStyle(control).backgroundColor;
   const knob=getComputedStyle(control,'::after');
   const ok=off!==on && knob.backgroundColor!==on && parseFloat(knob.transitionDuration)<=0.000001;
   control.remove();return ok;
  }""",skin),skin
 p.add_init_script("window.mediaFlyout={onState(fn){window.showTrack=fn},command(){}}")
 p.goto((root/'flyout.html').as_uri())
 p.evaluate("""()=>window.showTrack({lang:'el',theme:'light',owner:'audio',id:1,title:'Δοκιμή',
   playing:true,labels:{audio:'Ήχος',seek:'Χρόνος',volume:'Ένταση'},
   progress:{position:2,duration:120,volume:37,muted:false}})""")
 for selector,value,label in [('#seek','750','1:30 / 2:00'),('#volume','68','68%')]:
  slider=p.locator(selector)
  slider.evaluate("(el,value)=>{el.value=value;el.dispatchEvent(new Event('input'))}",value)
  assert slider.get_attribute('aria-valuetext')==label
 print('PASS active switches with reduced motion across all themes and flyout time/volume previews')
 p.emulate_media(forced_colors='active',reduced_motion='reduce')
 for width,height in [(320,250),(420,310)]:
  p.set_viewport_size(dict(width=width,height=height))
  assert p.evaluate("""()=>{document.querySelector('#title').textContent='Σύνθεση '.repeat(60);const c=document.querySelector('.flyout-card');return c.scrollWidth<=c.clientWidth+1 && c.scrollHeight<=c.clientHeight+1}"""),(width,height)
 # Isolate the actual settings controls. Simulate only Electron's acknowledgement.
 for scale in (1,1.25,1.5,1.75,2):
  page=b.new_page(viewport={'width':1180,'height':760},device_scale_factor=scale)
  page.goto((root/'index.html').as_uri(),wait_until='domcontentloaded')
  code=js[js.index('const surfaceMode ='):js.index('function applySkin(theme)')]
  page.evaluate("""() => {
   const box=document.querySelector('#surfaceMode').closest('.opt-box');
   document.body.replaceChildren(box);
   window.waveframe={onMaterial(cb){this.notify=cb},sendThemeChange(theme,value){this.notify(value,false)}};
   const OpsisFeatureGuide={setIfChanged(storage,key,value){storage.setItem(key,value)}};
   const t=()=> 'Default';
   """+code+"}")
  assert page.evaluate('devicePixelRatio')==scale
  for mode in ('mica','acrylic','none'):
   page.select_option('#surfaceMode',mode)
   assert page.evaluate("""mode=>document.documentElement.dataset.material===mode &&
     localStorage.getItem('waveframe.material')===mode &&
     document.querySelector('.surface-row').scrollWidth<=document.querySelector('.surface-row').clientWidth &&
     (getComputedStyle(document.documentElement).backgroundColor==='rgba(0, 0, 0, 0)')===(mode!=='none')""",mode),(scale,mode)
  page.evaluate("window.waveframe.notify('none',true)")
  assert page.evaluate("document.documentElement.hasAttribute('data-solid-surface')")
  page.close()
 print('PASS material selector, persistence, transparency and fallback at 100/125/150/175/200 percent')
 help_page=b.new_page(viewport={'width':340,'height':520})
 errors=[]
 help_page.on('pageerror',lambda error:errors.append(str(error)))
 for lang,skin in zip('en fr de es it pt ru tr pl nl sv da no fi cs sk hu ro uk el'.split(),skins):
  help_page.goto((root/'help.html').as_uri()+'?lang='+lang+'&theme='+skin)
  assert not errors,errors
  assert help_page.evaluate('''lang=>document.querySelector('[role=tablist]').lang===lang &&
   document.querySelectorAll('[role=tab]').length===4 &&
   document.querySelector('#featureHelpList').childElementCount>0 &&
   document.documentElement.scrollWidth<=innerWidth && document.documentElement.scrollHeight<=innerHeight''',lang),lang
  expected=p.evaluate('''skin=>{document.documentElement.dataset.theme=skin;return getComputedStyle(document.documentElement).getPropertyValue('--bg')}''',skin)
  assert help_page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--bg')")==expected,skin
  help_page.locator('#tab-guide').focus()
  help_page.keyboard.press('ArrowLeft')
  assert help_page.locator('#tab-license').get_attribute('aria-selected')=='true'
  help_page.keyboard.press('Control+f')
  assert help_page.evaluate("document.activeElement.id==='featureHelpSearch' && document.querySelector('#help-guide').offsetHeight>0")
 assert not errors,errors
 print('PASS 20 help languages and shared skins, narrow window, keyboard navigation and search')
 b.close()
 print('PASS 20 skins x 3 widths, 21 choices, selection, focus return, forced colors and 2 flyout sizes')
