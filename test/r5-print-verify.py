"""Verify actual PDFs emitted by the existing application and Windows printer driver."""
import json, sys, time
from pathlib import Path
import fitz

root=Path(sys.argv[1])
status=json.loads((root/'driver-status.json').read_text(encoding='utf-8-sig'))
cases=json.loads((root/'print-cases.json').read_text(encoding='utf-8-sig'))['cases']
report={'driver':status,'cases':[],'result':'PASS'}
def inspect(file,case):
    with fitz.open(file) as doc:
        if len(doc)!=1: raise ValueError(f'{file.name}: {len(doc)} pages')
        page=doc[0]
        mm=[page.rect.width*25.4/72,page.rect.height*25.4/72]
        pix=page.get_pixmap(matrix=fitz.Matrix(1.5,1.5),colorspace=fitz.csRGB,alpha=False)
        pix.save(root/(file.stem+'.png'))
        if max(abs(a-b) for a,b in zip(mm,[case['width'],case['height']]))>2:
            raise ValueError(f'{file.name}: incorrect paper {mm}')
        data=pix.samples; stride=pix.stride
        # Locate real saturated artwork, ignoring paper and neutral text.
        xmin,ymin,xmax,ymax=pix.width,pix.height,-1,-1
        for y in range(pix.height):
            for x in range(pix.width):
                i=y*stride+x*3;r,g,b=data[i:i+3]
                if max(r,g,b)-min(r,g,b)>45 and min(r,g,b)<200:
                    xmin=min(xmin,x);xmax=max(xmax,x);ymin=min(ymin,y);ymax=max(ymax,y)
        if xmax<0: raise ValueError(f'{file.name}: no colored collage artwork')
        bounds=[xmin*mm[0]/pix.width,ymin*mm[1]/pix.height,(xmax+1)*mm[0]/pix.width,(ymax+1)*mm[1]/pix.height]
        if min(bounds[0],bounds[1],mm[0]-bounds[2],mm[1]-bounds[3])<case['margin']-2:
            raise ValueError(f'{file.name}: artwork crosses print margins {bounds}')
        return {'paper_mm':mm,'artwork_bounds_mm':bounds,'pages':len(doc)}
if len(cases)!=2: raise SystemExit('Missing print fixture cases')
for case in cases:
    result={'orientation':case['orientation'],'submission':case['submission']}
    try:
        ref=inspect(root/case['reference'],case);result['reference']=ref
        if status['status']!='available':
            result['result']='BLOCKED';report['result']='BLOCKED' if report['result']!='FAIL' else 'FAIL'
        else:
            if case['submission']!='submitted':raise ValueError('Native printer submission failed')
            file=root/case['driver']
            end=time.monotonic()+60
            while time.monotonic()<end:
                if file.exists():
                    try:
                        with fitz.open(file) as d:
                            if len(d)>0:break
                    except Exception:pass
                time.sleep(1)
            native=inspect(file,case);result['native']=native
            delta=max(abs(a-b) for a,b in zip(ref['artwork_bounds_mm'],native['artwork_bounds_mm']))
            result['max_position_delta_mm']=delta
            if delta>3:raise ValueError(f'Print/PDF artwork placement differs by {delta:.2f} mm')
            result['result']='PASS'
    except Exception as error:
        result['error']=str(error);result['result']='FAIL';report['result']='FAIL'
    report['cases'].append(result)
(root/'print-verification.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps(report,indent=2))
if report['result']!='PASS':raise SystemExit(1)
