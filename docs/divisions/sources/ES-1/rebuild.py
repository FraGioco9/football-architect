from pathlib import Path
import ctypes as C, ctypes.util, hashlib, json, math, sys, unicodedata, io
from lxml import etree as E
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.svgLib.path import parse_path
from fontTools.pens.recordingPen import RecordingPen, DecomposingRecordingPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.basePen import BasePen
from shapely.geometry import Polygon
from shapely.ops import unary_union
from shapely.affinity import affine_transform
import fontTools, shapely, cairosvg
from PIL import Image, ImageChops
D=Path(__file__).resolve().parent
src=D/'Emblema intrecciato e tipografia classica(1).svg'; fp=D/'Cinzel-VariableFont_wght(4).ttf'
sha=lambda b:hashlib.sha256(b).hexdigest()
raw=fp.read_bytes(); f=TTFont(io.BytesIO(raw)); assert f['name'].getDebugName(1)=='Cinzel'; assert any(a.axisTag=='wght' and a.minValue<=800<=900<=a.maxValue for a in f['fvar'].axes)
# HarfBuzz C API; shape original variable font at exact requested axis.
hb=C.CDLL(ctypes.util.find_library('harfbuzz'))
def fn(name,restype,*argtypes):
 x=getattr(hb,name); x.restype=restype;x.argtypes=argtypes;return x
P=C.c_void_p; I=C.c_int; U=C.c_uint; S=C.c_char_p
class Variation(C.Structure):_fields_=[('tag',U),('value',C.c_float)]
class Info(C.Structure):_fields_=[('codepoint',U),('mask',U),('cluster',U),('var1',U),('var2',U)]
class Pos(C.Structure):_fields_=[('x_advance',I),('y_advance',I),('x_offset',I),('y_offset',I),('var',U)]
blob=fn('hb_blob_create',P,S,U,I,P,P)(raw,len(raw),0,None,None)
face=fn('hb_face_create',P,P,U)(blob,0)
hfont=fn('hb_font_create',P,P)(face)
fn('hb_ot_font_set_funcs',None,P)(hfont); upem=f['head'].unitsPerEm
fn('hb_font_set_scale',None,P,I,I)(hfont,upem,upem)
version=fn('hb_version_string',S)().decode()
def shape(s,w):
 v=Variation(int.from_bytes(b'wght','big'),w);fn('hb_font_set_variations',None,P,C.POINTER(Variation),U)(hfont,C.byref(v),1)
 b=fn('hb_buffer_create',P)(); u=s.encode();fn('hb_buffer_add_utf8',None,P,S,I,U,I)(b,u,len(u),0,len(u));fn('hb_buffer_guess_segment_properties',None,P)(b);fn('hb_shape',None,P,P,P,U)(hfont,b,None,0)
 n=U(); infos=fn('hb_buffer_get_glyph_infos',C.POINTER(Info),P,C.POINTER(U))(b,C.byref(n)); pos=fn('hb_buffer_get_glyph_positions',C.POINTER(Pos),P,C.POINTER(U))(b,C.byref(n))
 out=[(f.getGlyphName(infos[i].codepoint),infos[i].cluster,pos[i].x_advance,pos[i].x_offset,pos[i].y_offset) for i in range(n.value)];fn('hb_buffer_destroy',None,P)(b);return out

def bounds(rec):
 p=BoundsPen(None);rec.replay(p);return p.bounds

def path(rec):
 p=SVGPathPen(None);rec.replay(p);return p.getCommands()

class Normal(BasePen):
 def __init__(self):super().__init__(None);self.r=RecordingPen()
 def _moveTo(self,p):self.r.moveTo(p)
 def _lineTo(self,p):self.r.lineTo(p)
 def _curveToOne(self,a,b,c):self.r.curveTo(a,b,c)
 def _qCurveToOne(self,a,b):self.r.qCurveTo(a,b)
 def _closePath(self):self.r.closePath()
 def _endPath(self):self.r.endPath()
def norm(r):
 p=Normal();r.replay(p);return p.r
def transform(rec,t):
 p=RecordingPen();rec.replay(TransformPen(p,t));return p

def union_bounds(bs):return (min(b[0] for b in bs),min(b[1] for b in bs),max(b[2] for b in bs),max(b[3] for b in bs))
# Flatten curves only for diagnostic distances, never for output.
class Flat(BasePen):
 def __init__(self):super().__init__(None);self.rings=[];self.points=[]
 def _moveTo(self,p):self.points=[p]
 def _lineTo(self,p):self.points.append(p)
 def _curveToOne(self,a,b,c):
  p=self.points[-1];self.points.extend(tuple((1-t)**3*p[j]+3*(1-t)**2*t*a[j]+3*(1-t)*t*t*b[j]+t**3*c[j] for j in (0,1)) for t in (i/128 for i in range(1,129)))
 def _qCurveToOne(self,a,b):
  p=self.points[-1];self.points.extend(tuple((1-t)**2*p[j]+2*(1-t)*t*a[j]+t*t*b[j] for j in (0,1)) for t in (i/128 for i in range(1,129)))
 def _closePath(self):self.rings.append(self.points);self.points=[]
 def _endPath(self):self._closePath()
def geom(rec):
 p=Flat();rec.replay(p);g=Polygon()
 for ring in p.rings:g=g.symmetric_difference(Polygon(ring).buffer(0))
 return g
root=E.parse(str(src)).getroot(); original=RecordingPen();parse_path(root[-1].get('d'),original);parts=[]
for op,args in original.value:
 if op=='moveTo':parts.append(RecordingPen())
 getattr(parts[-1],op)(*args)
assert len(parts)==21 and all(bounds(p)[1]>1024 for p in parts[:18]) and all(bounds(p)[3]<1024 for p in parts[18:])
symbol=parts[18:];b=union_bounds([bounds(p) for p in symbol]);s=921.6/max(b[2]-b[0],b[3]-b[1]);tx=512-s*(b[0]+b[2])/2;ty=512-s*(b[1]+b[3])/2
st=(s,0,0,s,tx,ty); sym=[transform(p,st) for p in symbol];sb=union_bounds([bounds(p) for p in sym]); sg=[geom(p) for p in sym]; gaps=[sg[i].distance(sg[1]) for i in (0,2)]
lines=[]
for text,w,cap in [('LIGA DE LA',800,86),('UNIÓN',900,130)]:
 assert text==unicodedata.normalize('NFC',text) and all(ord(c) in f.getBestCmap() for c in text)
 inst=instantiateVariableFont(f,{'wght':w},inplace=False);gs=inst.getGlyphSet(); direct=f.getGlyphSet(location={'wght':w}); assert inst['OS/2'].usWeightClass==w
 shaped=shape(text,w); recs=[]; x=0; verify=[]; track=0
 for name,cluster,adv,ox,oy in shaped:
  assert name!='.notdef';p=DecomposingRecordingPen(gs);gs[name].draw(p);q=DecomposingRecordingPen(direct);direct[name].draw(q)
  # Independent extraction via variable glyphset vs instanced font; compare path points.
  assert [a for a,_ in p.value]==[a for a,_ in q.value],name
  err=max([abs(v-z) for (_,aa),(_,bb) in zip(p.value,q.value) for a,b in zip(aa,bb) for v,z in zip(a,b)] or [0]);verify.append(err);assert err<=1.0,(name,err)
  if p.value:recs.append((name,transform(p,(1,0,0,1,x+ox,oy))))
  x+=adv+track
 b=union_bounds([bounds(p) for _,p in recs]);sc=min(cap/inst['OS/2'].sCapHeight,896/(b[2]-b[0])); ht=(b[3]-b[1])*sc
 lines.append(dict(text=text,weight=w,scale=sc,cap_height=sc*inst['OS/2'].sCapHeight,tracking=track,shaped=shaped,raw_bounds=b,height=ht,recs=recs,outline_max_delta=max(verify)))
# exact painted gap 36, block center 1244
height=sum(l['height'] for l in lines)+36; top=1244-height/2
for l in lines:
 b=l['raw_bounds'];sc=l['scale']; t=(sc,0,0,-sc,512-sc*(b[0]+b[2])/2,top+sc*b[3]); l['paths']=[(n,transform(p,t)) for n,p in l['recs']];l['bounds']=union_bounds([bounds(p) for _,p in l['paths']]);
 gg=[geom(p) for _,p in l['paths']];l['min_glyph_gap']=min(gg[i].distance(gg[j]) for i in range(len(gg)) for j in range(i+1,len(gg)));l['overlap_area']=sum(gg[i].intersection(gg[j]).area for i in range(len(gg)) for j in range(i+1,len(gg)));assert l['overlap_area']==0
 top=l['bounds'][3]+36
primary='#B13927';secondary='#243039';meta={'schemaVersion':1,'project':'Football Conductor','competitionId':'ES-1','competitionName':'Liga de la Unión','assetType':'competition-logo','assetRole':'master','variant':'primary','theme':'light','viewBox':[0,0,1024,1480],'palette':{'light':{'primary':primary,'secondary':secondary},'dark':{'primary':'#FF927D','secondary':'#F5F1E8'}},'typography':{'family':'Cinzel','primaryWeight':900,'secondaryWeight':800,'outlined':True,'provenanceStatus':'verified','fontVersion':f['name'].getDebugName(5),'fontSource':'User-supplied Cinzel variable TTF','fontLicense':'SIL Open Font License 1.1','fontSha256':sha(raw)},'provenance':{'sourceType':'user-supplied-svg','sourceSha256':sha(src.read_bytes()),'artworkAuthor':None,'artworkLicense':None}}
ns='http://www.w3.org/2000/svg'; R=E.Element('svg',nsmap={None:ns},viewBox='0 0 1024 1480',width='1024',height='1480');E.SubElement(R,'title').text='Liga de la Unión — Primary Light';E.SubElement(R,'desc').text='Football Conductor competition logo master. Symbol and outlined wordmark.';E.SubElement(R,'metadata').text=json.dumps(meta,ensure_ascii=False,indent=2).replace('\n','\n  ')
G=E.SubElement(R,'g',id='Symbol');
for indices,color,role in [([0,2],secondary,'Secondary'),([1],primary,'Primary')]:
 g=E.SubElement(G,'g',id='Symbol'+role)
 for i in indices:E.SubElement(g,'path',fill=color,d=path(sym[i]))
G=E.SubElement(R,'g',id='Wordmark');
for l in lines:
 g=E.SubElement(G,'g',id='Wordmark'+('Primary' if l['weight']==900 else 'Secondary'))
 for name,p in l['paths']:E.SubElement(g,'path',fill=primary if l['weight']==900 else secondary,d=path(p))
E.indent(R,space='  '); data=b'<?xml version="1.0" encoding="UTF-8"?>\n'+E.tostring(R,encoding='utf-8')+b'\n';out=D/'ES-1-master.svg';out.write_bytes(data)
# Reparse final paths and compare all commands/coordinates to font-derived records.
rr=E.fromstring(data); assert json.loads(rr[2].text)==meta; assert [E.QName(e).localname for e in rr]==['title','desc','metadata','g','g']; final_error=0
for lg,l in zip(rr[4],lines):
 for el,(_,p) in zip(lg,l['paths']):
  assert el.get('d')==path(p)
  q=RecordingPen();parse_path(el.get('d'),q)
  a,b=geom(p),geom(q)
  delta=a.symmetric_difference(b).area
  final_error=max(final_error,delta)
assert final_error<1e-8
assert set(e.get('fill') for e in rr.iter() if e.get('fill'))=={primary,secondary}
assert all(E.QName(e).localname in {'svg','title','desc','metadata','g','path'} for e in rr.iter())
# Render transient previews; verify metadata has no effect, transparent corners, compact extraction, themes and sizes.
from copy import deepcopy
from PIL import ImageDraw
render=lambda r,w,h:Image.open(io.BytesIO(cairosvg.svg2png(bytestring=E.tostring(r),output_width=w,output_height=h))).convert('RGBA')
no=deepcopy(rr);[no.remove(no[0]) for _ in range(3)];a=render(rr,1024,1480);bim=render(no,1024,1480);assert a.tobytes()==bim.tobytes();assert a.getpixel((0,0))[3]==0
compact=E.Element('svg',nsmap={None:ns},viewBox='0 0 1024 1024',width='1024',height='1024');compact.append(deepcopy(rr[3]));
# Compare symbol geometry to source with identical transformation and monochrome fill.
orig=E.Element('svg',nsmap={None:ns},viewBox='0 0 1024 1024');E.SubElement(orig,'path',fill='#000000',d=' '.join(path(p) for p in symbol),transform=f'matrix({s} 0 0 {s} {tx} {ty})');mono=deepcopy(compact)
for e in mono.iter():
 if e.get('fill'):e.set('fill','#000000')
alpha_diff=ImageChops.difference(render(orig,1024,1024).getchannel('A'),render(mono,1024,1024).getchannel('A'));hist=alpha_diff.histogram();diff_pixels=sum(hist[1:]);max_diff=max(i for i,v in enumerate(hist) if v)
dark=deepcopy(rr);darkc=deepcopy(compact)
for r in [dark,darkc]:
 for e in r.iter():
  if e.get('fill'):e.set('fill',{'#B13927':'#FF927D','#243039':'#F5F1E8'}[e.get('fill')])
canvas=Image.new('RGB',(800,480),'#ffffff');draw=ImageDraw.Draw(canvas)
for j,(r,c,bg) in enumerate([(rr,compact,'#ffffff'),(dark,darkc,'#192128')]):
 x=j*400;draw.rectangle((x,0,x+399,479),fill=bg);im=render(r,256,370);canvas.paste(im,(x+72,8),im)
 for i,size in enumerate([16,24,32,48,64,96,128]):
  im=render(c,size,size)
  if size==128:continue
  xx=x+10+sum([16,24,32,48,64,96][:i])+i*12;canvas.paste(im,(xx,390),im)
 render(c,128,128)
 for size in [96,128,192,256]:render(r,size,round(size*1480/1024))
 for size in [16,24,32,48,64,96,128]:render(mono,size,size)
canvas.save('/tmp/es1qa.png')
result={'font_sha256':sha(raw),'source_sha256':meta['provenance']['sourceSha256'],'master_sha256':sha(data),'font_version':meta['typography']['fontVersion'],'fonttools':fontTools.__version__,'harfbuzz':version,'cairosvg':cairosvg.__version__,'shapely':shapely.__version__,'symbol_bounds':sb,'symbol_scale':s,'symbol_translation':[tx,ty],'symbol_gap_estimates':gaps,'wordmark_bounds':union_bounds([l['bounds'] for l in lines]),'lines':[{k:v for k,v in l.items() if k not in ['recs','paths']} for l in lines],'serialized_outline_symmetric_difference_area':final_error,'mono_render_alpha_different_pixels':diff_pixels,'mono_render_alpha_max_delta':max_diff}
print(json.dumps(result,ensure_ascii=False,indent=2));(D/'ES-1-misurazioni.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
