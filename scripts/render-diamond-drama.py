"""DIAMOND original silent animated microdrama. Run: python script.py EPISODE > episode.mp4.
Requires Pillow, ffmpeg, and DejaVu fonts. No audio track is generated.
"""
import math, sys, subprocess, os, io
from PIL import Image, ImageDraw, ImageFont
W,H,FPS,SCENE=320,568,15,7
FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
BOLD='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
SERIF='/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf'
def font(n,b=False):return ImageFont.truetype(BOLD if b else FONT,n)
def serif(n):return ImageFont.truetype(SERIF,n)
small,mid,large=font(11),font(15,True),serif(27)
episodes=[
 ('The invitation',[
 ('A private invitation','Nia','I thought I was the only guest.','night',0,1),
 ('A surprise arrival','Jules','The host asked both of us to come.','night',0,1),
 ('A secret note','Nia','Look. That envelope has my name on it.','lounge',0,1),
 ('The first secret','Jules','Do not open it until midnight.','lounge',0,1)]),
 ('The missing key',[
 ('Midnight at the villa','Nia','The envelope says someone lied.','lounge',0,1),
 ('A locked door','Jules','Then why did the host leave us this key?','hall',1,0),
 ('Someone is watching','Nia','I saw a light behind that door.','hall',0,1),
 ('The second secret','Jules','The key is gone. Someone took it.','hall',0,1)]),
 ('The secret guest',[
 ('Morning after','Nia','Who had access to our room?','dawn',0,1),
 ('The mystery guest','Sol','You two were never meant to meet.','dawn',2,0),
 ('An unexpected clue','Jules','You know the host, do you not?','lounge',1,2),
 ('The ultimatum','Sol','Meet me at the rooftop before sunset.','lounge',2,1)]),
 ('The rooftop promise',[
 ('Sunset on the roof','Nia','Tell us why we are really here.','dawn',0,2),
 ('The missing host','Sol','The villa belongs to your families.','dawn',2,0),
 ('The truth','Jules','Then the letter was meant for both of us.','night',1,0),
 ('A new invitation','Nia','Tomorrow, we find the person who sent it.','night',0,1)])]
people=[
  ('NIA',(173,105,74),(30,23,25),(168,76,119),'wave'),
  ('JULES',(232,176,131),(86,46,35),(40,117,133),'short'),
  ('SOL',(211,145,92),(38,35,29),(126,103,62),'short')
]
def ptext(d,xy,s,f,fill,anchor=None):
 d.text(xy,s,font=f,fill=fill,anchor=anchor)
def gradient(a,b):
 im=Image.new('RGB',(W,H));d=ImageDraw.Draw(im)
 for y in range(H):
  t=y/(H-1);d.line((0,y,W,y),fill=tuple(round(a[i]*(1-t)+b[i]*t) for i in range(3)))
 return im
def background(place):
 if place=='dawn': im=gradient((75,63,109),(239,139,102))
 elif place=='night': im=gradient((15,27,53),(66,57,86))
 elif place=='hall': im=gradient((29,32,47),(94,68,55))
 else: im=gradient((24,31,48),(90,65,55))
 d=ImageDraw.Draw(im)
 if place in ('night','dawn'):
  d.ellipse((202,92,272,162),fill=(236,194,134) if place=='dawn' else (201,209,214))
  for i in range(11):
   x=i*31-8; h=40+(i*53)%120
   d.rectangle((x,310-h,x+25,356),fill=(32,38,65) if place=='night' else (85,67,91))
   for yy in range(320-h,340,13):
    if (i+yy)%3:d.rectangle((x+5,yy,x+9,yy+4),fill=(183,131,81))
  d.rectangle((0,345,W,451),fill=(37,47,67) if place=='night' else (109,72,82))
  d.line((0,352,W,352),fill=(223,183,130),width=3)
  for x in range(4,W,34):d.line((x,355,x,420),fill=(120,113,122),width=2)
  for x,inv in [(12,1),(308,-1)]:
   d.line((x,349,x+12*inv,180),fill=(27,46,45),width=11)
   for dx,dy in ((40,-25),(65,0),(45,26),(15,-53),(-38,-30),(-45,13)):
    d.line((x+12*inv,183,x+dx*inv,183+dy),fill=(24,59,54),width=12)
 else:
  for x in (12,112,212):
   d.rounded_rectangle((x,90,x+92,315),radius=38,fill=(38,43,63),outline=(155,119,79),width=3)
   if place=='hall':
    d.rectangle((x+15,145,x+77,314),fill=(63,51,52),outline=(153,110,74),width=2)
    d.ellipse((x+59,238,x+65,244),fill=(245,197,115))
   else:
    d.line((x+46,105,x+46,314),fill=(140,110,80),width=2);d.line((x+4,198,x+89,198),fill=(117,91,70),width=2)
    for i in range(5):
     xx=x+9+i*15; d.rectangle((xx,256-(i*19)%48,xx+10,313),fill=(50,58,76))
  d.rectangle((0,356,W,451),fill=(44,33,46))
  for i in range(0,W,48):d.line((160,354,i,451),fill=(119,89,75),width=1)
  d.line((0,356,W,356),fill=(188,145,90),width=3)
  d.ellipse((135,70,185,85),fill=(235,191,118))
  for x in (141,159,178):d.line((x,70,160,31),fill=(181,142,85),width=2)
 return im
def character(d,index,x,y,flip,phase,talking):
 name,skin,hair,coat,style=people[index]
 # gentle breathing / shifting stance, speaking hand gesture and mouth
 wave=math.sin(phase*2.8)
 y+=round(2*wave); x+=round(2*math.sin(phase*1.4))
 side=flip; dark=tuple(int(v*.68) for v in coat)
 # shadow, hips, legs
 d.ellipse((x-52,y+179,x+52,y+196),fill=(27,27,39))
 d.rounded_rectangle((x-30,y+102,x-2,y+190),radius=10,fill=dark)
 d.rounded_rectangle((x+2,y+102,x+30,y+190),radius=10,fill=dark)
 d.rounded_rectangle((x-37,y+178,x-1,y+190),radius=5,fill=(23,25,34))
 d.rounded_rectangle((x+1,y+178,x+37,y+190),radius=5,fill=(23,25,34))
 # hair silhouette
 if style=='wave':d.rounded_rectangle((x-38,y-85,x+38,y+25),radius=30,fill=hair)
 # neck and jacket
 d.rounded_rectangle((x-12,y-11,x+12,y+22),radius=8,fill=skin)
 d.polygon([(x-30,y+4),(x-52,y+22),(x-41,y+108),(x+41,y+108),(x+52,y+22),(x+30,y+4)],fill=coat)
 d.polygon([(x-16,y+4),(x,y+40),(x+16,y+4),(x+31,y+8),(x+7,y+60),(x-7,y+60),(x-31,y+8)],fill=dark)
 # jacket cuffs and active arm
 d.line((x-43,y+23,x-48,y+73,x-41,y+100),fill=coat,width=19)
 d.ellipse((x-48,y+91,x-35,y+110),fill=skin)
 arm_y=y+63-round((14+8*wave) if talking else 0)
 d.line((x+side*43,y+23,x+side*49,y+61,x+side*(56 if talking else 43),arm_y),fill=coat,width=18)
 d.ellipse((x+side*(56 if talking else 43)-7,arm_y-7,x+side*(56 if talking else 43)+7,arm_y+7),fill=skin)
 # head & ears
 d.ellipse((x-31,y-80,x+31,y-9),fill=skin);d.ellipse((x-34,y-46,x-25,y-31),fill=skin);d.ellipse((x+25,y-46,x+34,y-31),fill=skin)
 d.pieslice((x-34,y-86,x+34,y-18),180,355,fill=hair)
 if style=='wave':
  d.polygon([(x-34,y-50),(x-35,y-66),(x-9,y-82),(x+29,y-65),(x+14,y-72),(x-20,y-63),(x-26,y-40)],fill=hair)
  d.ellipse((x-34,y-35,x-29,y-30),fill=(233,190,99));d.ellipse((x+29,y-35,x+34,y-30),fill=(233,190,99))
 else:d.polygon([(x-34,y-54),(x-32,y-72),(x-15,y-85),(x+18,y-83),(x+33,y-63),(x+29,y-46),(x+19,y-67),(x-12,y-70)],fill=hair)
 # face subtly follows conversation
 blink=(phase%3.9)<.12
 for ex in (x-12,x+12):
  d.line((ex-5,y-54,ex+4,y-55),fill=hair,width=2)
  if blink:d.line((ex-5,y-47,ex+5,y-47),fill=(44,31,35),width=2)
  else:
   d.ellipse((ex-5,y-50,ex+5,y-43),fill=(244,225,209));d.ellipse((ex-1+side,y-49,ex+4+side,y-44),fill=(42,31,40))
 d.line((x,y-46,x+side*3,y-36,x,y-35),fill=(129,76,66),width=2)
 m=2+round(abs(math.sin(phase*9))*3) if talking else 1
 d.ellipse((x-7,y-28-m,x+7,y-28+m),fill=(100,49,63))
 d.line((x-5,y-28,x+5,y-28),fill=(234,162,145),width=1)
 # fabric/emblem
 d.polygon([(x+25,y+27),(x+29,y+32),(x+25,y+37),(x+21,y+32)],fill=(245,200,128))
def subtitle(d,speaker,line):
 d.rounded_rectangle((13,442,307,548),radius=13,fill=(17,19,32),outline=(168,131,87),width=1)
 ptext(d,(25,455),speaker.upper(),font(10,True),(218,171,101))
 words=line.split(); rows=[]; row=''
 for word in words:
  trial=(row+' '+word).strip()
  if d.textlength(trial,font=mid)>267:rows.append(row);row=word
  else:row=trial
 if row:rows.append(row)
 for j,r in enumerate(rows):ptext(d,(25,478+j*21),r,mid,(248,242,231))
def frame(ep,scene,phase):
 title, scenes=episodes[ep]; label,speaker,line,place,a,b=scenes[scene]
 im=background(place);d=ImageDraw.Draw(im)
 # varying camera movement from scene to scene, plus moving city lights
 for k in range(5):
  xx=round((k*83+phase*4)%W); yy=103+(k*37)%86
  alpha=round(110+45*math.sin(phase*1.5+k))
  d.ellipse((xx,yy,xx+2,yy+2),fill=(alpha,alpha,alpha))
 d.rectangle((0,0,W,76),fill=(17,19,32))
 ptext(d,(13,13),'DIAMOND ORIGINALS',font(10,True),(228,190,136))
 ptext(d,(13,31),'THE GLASS HOUSE',large,(250,239,223))
 ptext(d,(306,15),f'EP {ep+1:02}',font(10,True),(213,184,126),'ra')
 ptext(d,(13,84),label,font(11,True),(251,232,188))
 # shift framing and speaking animation
 character(d,a,92,254,1,phase,speaker.upper()==people[a][0])
 character(d,b,226,254,-1,phase+.4,speaker.upper()==people[b][0])
 # on-table clue, varying between episodes
 if (ep,scene) in ((0,2),(0,3),(1,1),(1,3),(2,2),(3,2)):
  d.rounded_rectangle((118,405,202,433),radius=6,fill=(32,30,43),outline=(204,164,106),width=2)
  if ep==1:
   d.ellipse((152,408,166,422),outline=(238,199,117),width=3)
   d.line((164,420,179,427),fill=(238,199,117),width=3)
  else:
   d.polygon([(136,410),(184,410),(184,428),(136,428)],fill=(240,221,186))
   d.line((136,410,160,423,184,410),fill=(163,124,79),width=1)
 subtitle(d,speaker,line)
 # chapter progress lines
 for k in range(len(scenes)):
  d.rounded_rectangle((13+k*75,554,81+k*75,558),radius=2,fill=(101,82,81))
  done=1 if k<scene else min(1,phase/SCENE) if k==scene else 0
  if done>0:d.rounded_rectangle((13+k*75,554,13+k*75+int(68*done),558),radius=2,fill=(229,189,132))
 # cinematic fade at start/end
 fade=min(1,phase/.35,(SCENE-phase)/.3)
 if fade<1:im=Image.blend(Image.new('RGB',(W,H),(17,19,32)),im,max(0,fade))
 return im

def render(ep):
 duration=len(episodes[ep][1])*SCENE
 # Seekable anonymous-memory output gives regular MP4 (no disk writes).
 fd=os.memfd_create('diamond-drama')
 path=f'/proc/self/fd/{fd}'
 cmd=['ffmpeg','-hide_banner','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','pipe:0','-an','-c:v','libx264','-preset','fast','-crf','23','-pix_fmt','yuv420p','-g','45','-movflags','+faststart','-y','-f','mp4',path]
 p=subprocess.Popen(cmd,stdin=subprocess.PIPE,pass_fds=(fd,))
 for i in range(duration*FPS):
  sec=i/FPS; scene=int(sec//SCENE);p.stdin.write(frame(ep,scene,sec-scene*SCENE).tobytes())
 p.stdin.close()
 if p.wait():raise RuntimeError('ffmpeg failed')
 os.lseek(fd,0,os.SEEK_SET)
 data=b''
 while True:
  chunk=os.read(fd,65536)
  if not chunk:break
  data+=chunk
 os.close(fd)
 return data
if __name__=='__main__':sys.stdout.buffer.write(render(int(sys.argv[1])-1))
