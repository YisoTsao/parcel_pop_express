"""Subset jf open huninn to the characters the game UI uses and rename it (OFL reserved name).

usage (needs `pip install fonttools brotli`; the source TTF is not kept in the repo):
  curl -LO https://github.com/justfont/open-huninn-font/releases/download/v2.1/jf-openhuninn-2.1.ttf
  python scripts/fonts/subset_font.py jf-openhuninn-2.1.ttf public/fonts/meow-round.woff2 .
Re-run after adding UI text; characters outside the subset fall back to the system font.
"""
import pathlib, sys
from fontTools import subset
from fontTools.ttLib import TTFont

src, out, root = sys.argv[1], sys.argv[2], pathlib.Path(sys.argv[3])
chars = set(chr(c) for c in range(0x20, 0x7F))
chars |= set('，。、！？：；「」『』（）《》〈〉・…—～★☆✓×←→↑↓＋−％／')
for pattern in ('src/**/*.ts', 'src/**/*.tsx', 'src/**/*.json', 'index.html'):
    for path in root.glob(pattern):
        chars |= set(path.read_text(encoding='utf-8'))
chars = {c for c in chars if ord(c) >= 0x20}
font = TTFont(src)
options = subset.Options()
options.flavor = 'woff2'
options.layout_features = ['*']
options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
sub = subset.Subsetter(options)
sub.populate(text=''.join(sorted(chars)))
sub.subset(font)
for record in font['name'].names:
    if record.nameID in (1, 4, 16):
        record.string = 'Meow Round'
    elif record.nameID == 6:
        record.string = 'MeowRound-Regular'
    elif record.nameID == 3:
        record.string = 'MeowRound-Regular subset of jf open huninn 2.1'
font.flavor = 'woff2'
font.save(out)
cmap = font.getBestCmap()
print('requested', len(chars), 'covered', sum(1 for c in chars if ord(c) in cmap))
