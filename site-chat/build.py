from pathlib import Path
import shutil,json
from PIL import Image,ImageDraw,ImageFont
root=Path(__file__).resolve().parent.parent
out=root/'site-chat'/'dist'
if out.exists():shutil.rmtree(out)
out.mkdir()
base=root/'site-chat'
for name in ['index.html','scroll.html','scroll.css','scroll.js','shorts.css','app.css','app.js','manifest.webmanifest','sw.js','_headers','_routes.json','account.html','account.js','account.css','robots.txt','sitemap.xml','jeffrey-gustave.html','78247c71267d9d5cb24e9fe17ffe3423.txt','googleaa5b7beea7108e44.html']:
 shutil.copyfile(base/name,out/name)
(out/'.well-known').mkdir()
shutil.copyfile(base/'.well-known'/'diamond-identity-verification.txt',out/'.well-known'/'diamond-identity-verification.txt')
paths=['assets/cinema-catalog.json','assets/diamondsite-tab.gif','assets/ai-cinema/sealed-letter/preview.mp4','assets/ai-cinema/sealed-letter/continuation.mp4']
for path in paths:
 target=out/path;target.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(root/path,target)
source=Image.open(root/'icons/diamondsite-home-icon.png').convert('RGBA')
for size in (192,512):
 im=Image.new('RGB',(size,size),'#18120f');d=ImageDraw.Draw(im);fontpath=Path('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf');font=ImageFont.truetype(str(fontpath),int(size*.095)) if fontpath.exists() else ImageFont.load_default(size=int(size*.095));gem=source.copy();gem.thumbnail((int(size*.62),int(size*.62)));im.paste(gem,((size-gem.width)//2,(size-gem.height)//2),gem);d.text((size//2,int(size*.14)),'DIAMOND',fill='#e4c49e',font=font,anchor='mm');d.text((size//2,int(size*.86)),'SITE CHAT',fill='#e4c49e',font=font,anchor='mm');im.save(out/f'icon-{size}.png')
print(out)
