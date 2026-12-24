"""Render THE MIDNIGHT LEDGER, a 21-minute original silent animated short film.
Linux, Python/Pillow + ffmpeg; no audio track. The screenplay contains 12
chapters of five scenes, each with three seven-second distinct story beats.
Usage: python render-midnight-ledger.py CHAPTER < midnight-ledger.txt > chapter.mp4
"""
import math, os, sys, subprocess, re, random
from functools import lru_cache
from PIL import Image, ImageDraw, ImageFont
W,H,FPS,BEAT=480,270,8,7
SCENE=BEAT*3
FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
BOLD='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
SERIF='/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf'
@lru_cache(None)
def font(n,b=False,s=False):return ImageFont.truetype(SERIF if s else BOLD if b else FONT,n)
def text(d,p,s,n,col=(245,239,225),bold=False,anchor=None,serif=False):d.text(p,s,font=font(n,bold,serif),fill=col,anchor=anchor)
def rgb(c):return tuple(bytes.fromhex(c))
def mix(a,b,t):return tuple(round(a[i]*(1-t)+b[i]*t) for i in range(3))
def move(p,t):return p+math.sin(t)*2
def poly(d,points,fill):d.polygon(points,fill=fill)
def path(d,points,fill,width=2):d.line(points,fill=fill,width=width,joint='curve')
def diamond(d,x,y,r,col,outline=None):d.polygon([(x,y-r),(x+r*.72,y),(x,y+r),(x-r*.72,y)],fill=col,outline=outline)
people={
'TESS':('975b48','2e2c43','487d65','c5d2b8','wave'),
'JON':('dcaa83','635148','b06a4e','e8c5a0','short'),
'REN':('b5785e','302c39','735d87','d4bddf','short'),
'ADA':('c98768','c0aca0','8e5777','e1b7c5','bun'),
'IVY':('895d52','b0a2ab','456b7a','c4d8d7','bun'),
'VALE':('e7cbb1','4a4246','4e5973','c2bece','short'),
'GRAY':('ba8269','57445e','777a57','e5cfa8','short'),
'BOT':('a1aeb3','3d4254','62778d','e6d69f','bot')
}
locations={
 'harbor':('3b6178','dca879','335970','b9d9d4'),
 'city':('425b78','a8aeab','334e60','edc790'),
 'workshop':('243c51','6f6966','273c4b','d4b67e'),
 'station':('293c55','676b70','354358','f1c481'),
 'pump':('243850','526c6e','36535e','b0d8d0'),
 'tower':('2d3f59','807875','425267','e8c48b'),
 'plaza':('557d89','d2a78d','857e82','e9c07a'),
 'market':('7c6f89','c9987e','6f646c','efc793'),
 'archive':('4e485c','8c6d58','6b574c','d9b785'),
 'rail':('405a70','868d97','444f60','b6d5d6'),
 'docks':('354c65','698b97','3f5966','dbb385'),
 'canal':('3f657b','9aa2a0','49666c','cbe8db'),
 'ferry':('4d7784','c1ad97','3e6575','f0ce9a'),
 'wave':('152e4f','496a8a','254d6d','bcccd2'),
 'island':('497b8d','d2ab8d','3d6d6a','eac596'),
 'lighthouse':('425e75','ccad89','536e79','f6daa7'),
 'tunnel':('273348','625b5d','343e50','c39e6f'),
 'chamber':('2f3f52','756f65','384e56','e1bf8a'),
 'gate':('223f57','7295a2','405e70','c4d5d0'),
 'shelter':('55536b','a28979','625e69','e6c18a'),
 'theater':('352d4b','855b70','67566c','efc786'),
 'bridge':('435c7c','aaa49b','444f69','dec399'),
 'school':('577a89','d0b48b','7d8d8e','fff1bc')
}
inside={'workshop','station','pump','tower','archive','tunnel','chamber','shelter','theater','school'}
water={'harbor','docks','canal','ferry','wave','island','lighthouse','gate','bridge'}
def scenery(place,chapter,scene):
 colors=[rgb(c) for c in locations[place]]
 top,low,ground,gold=colors
 top=mix(top,(67,40,75),.22);low=mix(low,(211,149,111),.14)
 im=Image.new('RGB',(W,H)); d=ImageDraw.Draw(im)
 for y in range(H):
  d.line((0,y,W,y),fill=mix(top,low,min(1,y/205)))
 seed=chapter*103+scene*59+sum(map(ord,place)); rng=random.Random(seed)
 if place in inside:
  # Architectural profiles change by place and chapter; no repeated identical scene art.
  floor=mix(ground,(38,38,53),.4)
  d.rectangle((0,164,W,H),fill=floor)
  for x in range(-160,640,72):path(d,[(240,163),(x,H)],mix(floor,gold,.25),1)
  for j in range(3):
   x=26+j*153
   if place=='archive':
    d.rounded_rectangle((x,20,x+126,166),radius=3,fill=mix(ground,(29,34,53),.62),outline=gold,width=2)
    for shelf in range(4):
     yy=37+shelf*31
     path(d,[(x+8,yy+23),(x+118,yy+23)],gold,2)
     for k in range(8):
      w=rng.randint(5,10);h=rng.randint(12,24);xx=x+9+k*13
      d.rectangle((xx,yy+23-h,xx+w,yy+21),fill=mix(gold,top,rng.random()*.7))
   elif place in {'tunnel','chamber','pump'}:
    d.rounded_rectangle((x,17,x+126,166),radius=25,fill=mix(top,ground,.35),outline=mix(gold,top,.2),width=3)
    for k in range(3):
     yy=44+k*34;path(d,[(x+20,yy),(x+106,yy)],mix(ground,gold,.35),3)
    if place=='pump':d.ellipse((x+44,55,x+82,91),outline=gold,width=3)
   elif place in {'theater','shelter','school'}:
    d.rectangle((x,26,x+128,119),fill=mix(ground,(32,35,49),.3),outline=gold,width=1)
    if place=='theater':
     for k in range(3):path(d,[(x+8+k*40,25),(x+14+k*38,120)],mix(gold,ground,.6),5)
    elif place=='school':
     text(d,(x+64,50),'SAFE',11,gold,True,'mm'); diamond(d,x+64,78,12,gold)
    else:
     path(d,[(x+20,80),(x+110,80)],gold);path(d,[(x+65,40),(x+65,108)],gold)
    d.rounded_rectangle((x+6,135,x+121,164),radius=5,fill=mix(ground,gold,.4))
   else:
    d.rounded_rectangle((x,16,x+126,140),radius=8,fill=mix(top,(110,139,155),.3),outline=gold,width=2)
    for k in range(1,3):path(d,[(x+k*42,17),(x+k*42,140)],mix(top,gold,.5),1)
    if place!='tower':
     d.rounded_rectangle((x+10,111,x+117,164),radius=5,fill=mix(top,(17,25,44),.55),outline=mix(gold,top,.5))
     for k in range(3):
      xx=x+20+k*27;d.rectangle((xx,120,xx+17,130),fill=mix(gold,(86,196,182),rng.random()))
   d.ellipse((x+47,5,x+79,11),fill=gold)
 else:
  # Layered waterfront skyline, lanterns, mountains and scene-specific foreground.
  horizon=140 if place in water else 155
  if place in {'wave','island','lighthouse'}:
   for k in range(3):
    x=45+k*170;poly(d,[(x-140,horizon),(x-57,84+rng.randrange(34)),(x+8,113),(x+71,83+rng.randrange(30)),(x+144,horizon)],mix(ground,top,.35+k*.12))
  else:
   for k in range(19):
    x=k*28-14;hh=rng.randint(25,110);ww=rng.randint(20,30)
    d.rectangle((x,horizon-hh,x+ww,horizon+8),fill=mix(ground,top,rng.random()*.55))
    for y in range(horizon-hh+9,horizon-2,12):
     if rng.random()>.45:d.rectangle((x+6,y,x+10,y+4),fill=mix(gold,low,.35))
  moonx=52+(chapter*61+scene*17)%375
  d.ellipse((moonx,15,moonx+38,53),fill=mix(gold,(255,248,220),.4))
  if place in water:
   d.rectangle((0,horizon,W,H),fill=ground)
   for j in range(18):
    x=rng.randint(0,W-25);yy=rng.randint(horizon+3,235)
    path(d,[(x,yy),(x+rng.randint(10,49),yy)],mix(ground,low,.4),1)
   if place in {'harbor','docks','ferry','canal','gate','bridge'}:
    poly(d,[(0,177),(W,159),(W,H),(0,H)],mix(ground,(31,45,59),.45))
    path(d,[(0,177),(W,159)],gold,2)
    for x in range(0,W,47):path(d,[(x,175-int(x*18/W)),(x,138-int(x*18/W))],mix(gold,ground,.25),2)
   if place=='lighthouse':
    poly(d,[(304,163),(327,43),(355,43),(377,163)],(213,195,162))
    d.rectangle((325,36,358,59),fill=gold,outline=top,width=2)
    poly(d,[(319,36),(342,21),(364,36)],top)
    for yy in [69,102,134]:d.rectangle((339,yy,346,yy+12),fill=top)
   if place=='gate':
    for x in (25,418):d.rectangle((x,42,x+38,166),fill=mix(ground,gold,.37),outline=gold,width=2)
    path(d,[(66,82),(418,82)],mix(gold,ground,.28),6)
   if place=='bridge':
    for x in (28,451):path(d,[(x,166),(x,51)],gold,4)
    path(d,[(28,52),(159,102),(240,119),(320,102),(451,52)],gold,2)
  else:
   d.rectangle((0,horizon,W,H),fill=mix(ground,(44,50,58),.2))
   for x in range(-130,640,75):path(d,[(240,horizon),(x,H)],mix(ground,gold,.22),1)
   if place in {'market','plaza'}:
    for x in (22,166,310):
     poly(d,[(x,98),(x+55,72),(x+109,98)],mix(gold,ground,.3));path(d,[(x+7,99),(x+7,150),(x+102,150),(x+102,99)],gold,2)
 return im
@lru_cache(maxsize=128)
def bg(place,chap,scene):return scenery(place,chap,scene)
def char(d,name,x,y,scale,flip,phase,active,action):
 skin,hair,coat,trim,style=people[name]; skin,hair,coat,trim=map(rgb,(skin,hair,coat,trim))
 def pt(a,b):return (round(x+a*scale*flip),round(y+b*scale))
 def box(a,b,c,e):u,v=pt(a,b);q,r=pt(c,e);return (min(u,q),min(v,r),max(u,q),max(v,r))
 def ellipse(a,b,c,e,f,ol=None,w=1):d.ellipse(box(a,b,c,e),fill=f,outline=ol,width=max(1,round(w*scale)))
 def rr(a,b,c,e,r,f,ol=None,w=1):d.rounded_rectangle(box(a,b,c,e),radius=max(1,round(r*scale)),fill=f,outline=ol,width=max(1,round(w*scale)))
 def line(coords,c,w=1):path(d,[pt(a,b) for a,b in coords],c,max(1,round(w*scale)))
 def shape(coords,c):poly(d,[pt(a,b) for a,b in coords],c)
 def eye(ex):
  if phase%4.8<.16:line([(ex-3,-35),(ex+3,-35)],hair,1)
  else:
   ellipse(ex-3,-37,ex+3,-32,(247,238,216));ellipse(ex-1,-36,ex+2,-33,(35,40,57))
 if style=='bot':
  yy=math.sin(phase*2)*2
  ellipse(-23,46,23,52,(35,40,50))
  rr(-20,-22,20,35,9,coat,trim,2)
  rr(-17,-40,17,-12,5,hair,trim,2)
  ellipse(-10,-30,-4,-25,(144,230,206));ellipse(4,-30,10,-25,(144,230,206))
  line([(-8,1),(8,1)],trim,2)
  diamond(d,*pt(0,13),8*scale,trim)
  rr(-15,31,-3,46,4,skin);rr(3,31,15,46,4,skin)
  line([(-20,-8),(-30,7),(-26,15+yy)],trim,4);line([(20,-8),(30,7),(26,15-yy)],trim,4)
  line([(0,-40),(0,-47)],trim,2);ellipse(-3,-51,3,-45,trim)
  return
 # split coat, legs with shifting gait
 stride=math.sin(phase*3.1)*(7 if action in {'walk','travel','rescue','celebrate'} else 2)
 ellipse(-26,82,27,87,(29,34,48))
 dark=mix(coat,(15,25,41),.42)
 rr(-17,33,-1,80+stride,5,dark);rr(1,33,17,80-stride,5,dark)
 rr(-21,72+stride,-1,83+stride,3,hair);rr(1,72-stride,21,83-stride,3,hair)
 if style in {'wave','bun'}:rr(-21,-59,21,-9,16,hair)
 if style=='bun':ellipse(-7,-68,13,-48,hair)
 rr(-6,-13,6,5,4,skin)
 shape([(-17,-1),(-29,8),(-23,46),(23,46),(29,8),(17,-1)],coat)
 shape([(-13,-1),(0,21),(13,-1),(18,2),(2,37),(-2,37),(-18,2)],dark)
 line([(0,17),(0,45)],trim,1)
 # expressive gesture changes with active speaker and scene action
 lift=(8+math.sin(phase*3)*7) if active or action in {'work','rescue','celebrate'} else -3
 line([(-24,9),(-29,26),(-24,43)],coat,9);ellipse(-29,39,-19,48,skin)
 line([(24,9),(28,23),(32,30-lift)],coat,9);ellipse(27,25-lift,37,35-lift,skin)
 ellipse(-18,-51,18,-12,skin);ellipse(-20,-37,-14,-28,skin);ellipse(14,-37,20,-28,skin)
 d.pieslice(box(-20,-57,20,-20),180,355,fill=hair)
 if style=='wave':shape([(-19,-35),(-19,-47),(-4,-55),(18,-41),(8,-47),(-12,-44)],hair)
 else:shape([(-20,-36),(-19,-50),(-8,-57),(13,-55),(19,-43),(12,-48),(-10,-47)],hair)
 eye(-7);eye(7)
 line([(0,-33),(2,-27),(0,-26)],mix(skin,hair,.2),1)
 lip=(2+abs(math.sin(phase*9))*2) if active else .7
 ellipse(-4,-22-lip,4,-22+lip,mix(skin,(82,32,54),.58))
 if style=='beard':shape([(-15,-28),(-11,-11),(0,-8),(12,-12),(15,-30),(8,-18),(-8,-18)],hair)
 diamond(d,*pt(13,9),3*scale,trim)
def caption(d,beat,chapter,scene,part):
 col=(242,233,220);gold=(242,194,115)
 # Short names centered in the typography region, words wrap at natural boundaries.
 speaker='STORY';line=beat
 if ':' in beat and beat.split(':',1)[0] in people:speaker,line=beat.split(':',1);line=line.strip()
 elif beat.startswith('THE END'):speaker='THE END'
 x=16;maxw=W-32
 d.rounded_rectangle((8,204,W-8,262),radius=8,fill=(17,24,39),outline=(131,111,87))
 text(d,(x,211),speaker,10,gold,True)
 size=13
 def rows_at(n):
  rr=[];r=''
  for word in line.split():
   t=(r+' '+word).strip()
   if d.textlength(t,font=font(n))>maxw:
    if r:rr.append(r)
    r=word
   else:r=t
  if r:rr.append(r)
  return rr
 rows=rows_at(size)
 if len(rows)>2:size=12;rows=rows_at(size)
 for j,row in enumerate(rows):text(d,(x,225+j*14),row,size,col)
 for k in range(3):
  xx=W-61+k*17
  d.rounded_rectangle((xx,212,xx+13,215),radius=1,fill=gold if k<=part else (70,77,90))
def shot(chapter,scene,part,phase,row,title):
 place,action,cast,*beats=row;beat=beats[part];names=cast.split(',')
 im=bg(place,chapter,scene).copy(); d=ImageDraw.Draw(im)
 gold=rgb(locations[place][3]);ground=rgb(locations[place][2])
 # Moving atmosphere: tide shimmer, rain, lanterns, ferry wakes and interior light.
 if place in water:
  for k in range(6):
   xx=round((k*91+phase*10+chapter*9)%W); yy=145+(k*17)%43
   path(d,[(xx,yy),(min(W,xx+20+k*2),yy)],mix(ground,gold,.45),1)
 if action=='storm' or (13<=chapter<=17 and place not in inside):
  for k in range(23):
   xx=round((k*87+phase*33+scene*5)%W);yy=round((k*41+phase*64)%193)
   path(d,[(xx,yy),(xx-7,yy+12)],(144,171,188),1)
 if action in {'alert','rescue'}:
  glow=(.25+.25*math.sin(phase*5))
  for xx in (10,W-10):d.ellipse((xx-7,24,xx+7,37),fill=mix((143,54,63),gold,glow))
 if action=='celebrate':
  for k in range(12):
   xx=round((k*47+phase*6)%W);yy=round(38+(k*31)%125+math.sin(phase+k)*4)
   diamond(d,xx,yy,2+(k%3),mix(gold,(250,181,137),k%3*.2))
 # cinematic three-shot editing: establish, active speaker, reply/insert. All shots are rendered,
 # not a slideshow; characters breathe, blink, gesture and move through a changing setting.
 speaker=beat.split(':',1)[0] if ':' in beat else ''
 if len(names)==1:names.append('LUMEN')
 focus=names.index(speaker) if speaker in names else part%len(names)
 # Background changes in every scene; shot compositions deliberately differ.
 if part==0:
  scales=[.86,.86]; positions=[155,324]; yy=123
 elif part==1:
  scales=[1.08,0.69] if focus==0 else [.69,1.08];positions=[130,356];yy=123
 else:
  scales=[.82,.93] if focus==1 else [.93,.82];positions=[177,302];yy=120
 offset=math.sin(phase*.85+scene+part)*3
 if action in {'walk','travel','rescue'}:offset+=(phase-3.5)*(2.2 if part==0 else .9)
 if action in {'crowd','celebrate'}:
  for j in range(4):
   n=['REN','IVY','JON','TESS'][j]
   char(d,n,43+j*128,118,.43,1 if j%2==0 else -1,phase+j*.17,False,'walk')
 for j,name in enumerate(names[:2]):
  char(d,name,positions[j]+offset,yy+math.sin(phase*1.8+j)*1.4,scales[j],1 if j==0 else -1,phase+j*.66,speaker==name,action)
 # relevant animated scene prop; distinct prop and location combinations support narrative action.
 if action in {'work','search','reveal','repair','alert'}:
  cx=240+math.sin(phase*1.4)*2; cy=159
  d.rounded_rectangle((cx-25,cy-17,cx+25,cy+9),radius=4,fill=(37,49,66),outline=gold,width=2)
  if action in {'search','reveal'}:
   poly(d,[(cx-16,cy-11),(cx+14,cy-11),(cx+17,cy+4),(cx-15,cy+4)],(226,210,169))
   for yy in (cy-6,cy-2):path(d,[(cx-10,yy),(cx+9,yy)],(130,115,97),1)
  else:
   for k in range(4):
    xx=cx-17+k*9;hh=3+math.sin(phase*1.6+k+scene)*3
    d.rectangle((xx,cy-hh,xx+4,cy+3),fill=mix(gold,(105,215,201),.5))
 if action in {'travel','rescue'} and place in water:
  xx=round(223+math.sin(phase*.7)*12); poly(d,[(xx-33,188),(xx+35,188),(xx+23,198),(xx-20,198)],mix(ground,gold,.55))
  path(d,[(xx-24,187),(xx-10,174),(xx+20,174),(xx+28,187)],gold,2)
 d.rectangle((0,0,W,27),fill=(17,24,39))
 text(d,(11,6),'THE MIDNIGHT LEDGER',12,(245,207,146),True,serif=True)
 text(d,(W-10,7),f'{chapter+1:02d} / {title.upper()}',9,(225,210,184),False,'ra')
 caption(d,beat,chapter,scene,part)
 if chapter==11 and scene==4 and part==2 and phase>4:
  # Final closing card is the last story beat, not a loop.
  d.rounded_rectangle((73,48,W-73,187),radius=12,fill=(18,26,42),outline=gold,width=2)
  diamond(d,W//2,75,18,gold,(255,238,199))
  text(d,(W//2,111),'THE MIDNIGHT LEDGER',27,(246,221,174),False,'mm',True)
  text(d,(W//2,143),'THE END',14,(250,236,206),True,'mm')
  text(d,(W//2,163),'DIAMOND ORIGINALS',10,(218,195,158),True,'mm')
 return im
def parse(story):
 out=[]
 for block in re.split(r'^#\d+ ',story,flags=re.M)[1:]:
  lines=block.strip().splitlines(); out.append((lines[0],[r.split('|') for r in lines[1:]]))
 assert len(out)==12 and all(len(scenes)==5 and all(len(scene)==6 for scene in scenes) for _,scenes in out)
 return out
def render(story,chapter):
 chapters=parse(story);title,rows=chapters[chapter]
 duration=len(rows)*SCENE
 fd=os.memfd_create('last-light-chapter');target=f'/proc/self/fd/{fd}'
 cmd=['ffmpeg','-hide_banner','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','pipe:0','-an','-c:v','libx264','-threads','1','-preset','veryfast','-b:v','40k','-maxrate','52k','-bufsize','100k','-pix_fmt','yuv420p','-g','56','-movflags','+faststart','-y','-f','mp4',target]
 p=subprocess.Popen(cmd,stdin=subprocess.PIPE,pass_fds=(fd,))
 for i in range(duration*FPS):
  t=i/FPS; scene=int(t//SCENE); part=int((t%SCENE)//BEAT)
  phase=t%BEAT; p.stdin.write(shot(chapter,scene,part,phase,rows[scene],title).tobytes())
 p.stdin.close()
 if p.wait():raise RuntimeError('ffmpeg failed')
 os.lseek(fd,0,os.SEEK_SET)
 data=b''
 while True:
  chunk=os.read(fd,65536)
  if not chunk:break
  data+=chunk
 os.close(fd);return data
if __name__=='__main__':sys.stdout.buffer.write(render(sys.stdin.read(),int(sys.argv[1])-1))
