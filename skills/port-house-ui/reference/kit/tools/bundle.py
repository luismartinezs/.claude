# Inline the kit's stylesheets and script into a copy of a page, so it can be audited over file://
# (axe reads stylesheets by XHR, which file:// blocks). usage: python3 bundle.py page.html out-dir
import re, sys, os, shutil
page, out = sys.argv[1], sys.argv[2]
base = os.path.dirname(os.path.abspath(page)); os.makedirs(out, exist_ok=True)
s = open(page).read()
s = re.sub(r'<link rel="stylesheet" href="([^"]+)">', lambda m: '<style>\n' + open(os.path.join(base, m.group(1))).read() + '\n</style>', s)
# deferred scripts become inline modules (also deferred), so they still run after the page is parsed
s = re.sub(r'<script src="([^"]+)"( defer)?></script>', lambda m: ('<script type="module">' if m.group(2) else '<script>') + '\n' + open(os.path.join(base, m.group(1))).read() + '\n</script>', s)
# assets referenced relatively: copy the asset folder next to the output
for rel in set(re.findall(r'(?:src|srcset)="(\.\./assets/[^"]+)"', s)):
    s = s.replace(rel, 'assets/' + os.path.basename(rel))
src_assets = os.path.join(base, '..', 'assets') if os.path.isdir(os.path.join(base, '..', 'assets')) else os.path.join(base, 'assets')
if os.path.isdir(src_assets): shutil.copytree(src_assets, os.path.join(out, 'assets'), dirs_exist_ok=True)
open(os.path.join(out, 'index.html'), 'w').write(s); print('bundled', out)
