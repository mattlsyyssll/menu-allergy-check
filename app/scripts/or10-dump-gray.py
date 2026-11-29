# OR10 calibration helper: writes each real photo as 8-bit brightness at long side 640 (what the page draws to its small canvas)
# plus its original size, for scripts/or10-calibrate.ts to run src/photoCheck.ts on.
# Usage: python3 or10-dump-gray.py <outdir> [mode]   mode: real (default) | blur6 | blur10 | dark50 | dark30 (made-up degradations of the real photos)
import sys, os, glob, json
import numpy as np
from PIL import Image, ImageOps, ImageFilter
out = sys.argv[1]
mode = sys.argv[2] if len(sys.argv) > 2 else 'real'
os.makedirs(out, exist_ok=True)
K = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'kit') + '/'
idx = {}
for f in sorted(glob.glob(K + 'real-photos/menus/*') + glob.glob(K + 'real-photos-heldout/menus/*')):
    id_ = os.path.basename(f).split('.')[0]
    im = ImageOps.exif_transpose(Image.open(f))
    W, H = im.size
    if mode.startswith('blur'): im = im.convert('RGB').filter(ImageFilter.GaussianBlur(int(mode[4:]) * max(W, H) / 1920))
    if mode.startswith('dark'): im = Image.eval(im.convert('RGB'), lambda v: v * int(mode[4:]) / 100)
    s = min(1, 640 / max(W, H))
    w, h = max(1, round(W * s)), max(1, round(H * s))
    im2 = im.convert('RGBA')
    if (w, h) != (W, H): im2 = im2.resize((w, h), Image.BICUBIC)
    bg = Image.new('RGBA', im2.size, (255, 255, 255, 255)); bg.alpha_composite(im2)
    a = np.array(bg.convert('RGB')).astype(np.int64)
    g = ((a[..., 0] * 299 + a[..., 1] * 587 + a[..., 2] * 114) // 1000).astype(np.uint8)
    open(os.path.join(out, id_ + '.gray'), 'wb').write(g.tobytes())
    idx[id_] = {'origW': W, 'origH': H, 'w': w, 'h': h}
json.dump(idx, open(os.path.join(out, 'index.json'), 'w'))
print(len(idx), 'photos')
