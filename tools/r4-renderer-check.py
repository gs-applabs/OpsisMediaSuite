"""Chromium component checks, without Electron IPC. Requires Playwright and Chromium."""
from pathlib import Path
import re, os,sys
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]/'renderer'
js=(root/'app.js').read_text()
css=(root/'styles.css').read_text()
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
 p.goto((root/'flyout.html').as_uri())
 for width,height in [(320,250),(420,310)]:
  p.set_viewport_size(dict(width=width,height=height))
  assert p.evaluate("""()=>{document.querySelector('#title').textContent='Σύνθεση '.repeat(60);const c=document.querySelector('.flyout-card');return c.scrollWidth<=c.clientWidth+1 && c.scrollHeight<=c.clientHeight+1}"""),(width,height)
 b.close()
 print('PASS 20 skins x 3 widths, 21 choices, selection, focus return, forced colors and 2 flyout sizes')
