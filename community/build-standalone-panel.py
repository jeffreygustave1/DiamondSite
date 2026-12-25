"""Create standalone panel from canonical source; review-only, not live app build."""
from pathlib import Path
import shutil,sys
root=Path(__file__).resolve().parent.parent
dest=Path(sys.argv[1]).resolve() if len(sys.argv)==2 else root/'community'/'standalone-panel-dist'
dest.mkdir(parents=True,exist_ok=True)
html=(root/'community.html').read_text()
assert '<body>' in html and 'id="showSettings"' in html
html=html.replace('<body>','<body data-community-standalone="true">',1).replace('<button id="showSettings"','<button id="standaloneLogout" type="button" hidden>Sign out</button><button id="showSettings"',1).replace('>Return to DiamondSite</a>','>Return to Diamond Site Chat</a>',1)
(dest/'community.html').write_text(html)
(dest/'community').mkdir(exist_ok=True)
for name in ['member-chat.js','member-chat.css']:
 shutil.copyfile(root/'community'/name,dest/'community'/name)
print(dest)
