"""Rebuild the editable specimen plate. Uses only Python's standard library."""
from pathlib import Path
from random import Random
from xml.etree import ElementTree as ET

from terrain import mark

INK = 'http://www.inkscape.org/namespaces/inkscape'
ET.register_namespace('inkscape', INK)
label, mode = f'{{{INK}}}label', f'{{{INK}}}groupmode'
sheet = ET.Element('svg', xmlns='http://www.w3.org/2000/svg', width='1240', height='820',
                   viewBox='0 0 1240 820', version='1.1')
ET.SubElement(sheet, 'title').text = 'Terrain in ink · A specimen sheet'
ET.SubElement(sheet, 'desc').text = (
    'Terrain in ink © 2026 Atlas Engine contributors. Artwork licensed under CC BY 4.0. '
    'https://creativecommons.org/licenses/by/4.0/ · https://github.com/Balerion300/atlas-engine'
)


def layer(key, title):
    return ET.SubElement(sheet, 'g', {'id': key, label: title, mode: 'layer'})


def line(parent, d, color='#ad8651', width=1):
    ET.SubElement(parent, 'path', d=d, fill='none', stroke=color,
                  **{'stroke-width': str(width), 'stroke-linecap': 'round'})


def text(key, words, x, y, size, color='#343e32', *, caps=False, italic=False, center=False):
    attrs = {'font-family': 'Georgia, serif', 'font-size': str(size),
             'font-style': 'italic' if italic else 'normal',
             'text-anchor': 'middle' if center else 'start',
             'letter-spacing': '2.7' if caps else '0', label: words}
    ET.SubElement(words_layer, 'text', attrs, id=key, x=str(x), y=str(y), fill=color).text = words


def symbol(parent, key, kind, seed, x, y, scale, **options):
    # Local paths and an explicit transform give each editable object its own origin.
    group = ET.SubElement(parent, 'g', {'id': key, label: key.replace('-', ' ').title(),
        'transform': f'translate({x} {y}) scale({scale})', 'stroke-linejoin': 'round',
        'stroke-linecap': 'round', 'fill': 'none'})
    for path in mark(kind, 0, 0, Random(seed), **options):
        style = {'stroke-width' if k == 'width' else k: str(v) for k, v in path['style'].items()}
        ET.SubElement(group, 'path', style, d=path['d'])
    return group


paper = layer('paper', 'Paper and rules')
ET.SubElement(paper, 'rect', width='1240', height='820', fill='#f8efd6')
for inset, width in [(21, '2'), (27, '0.8')]:
    ET.SubElement(paper, 'rect', x=str(inset), y=str(inset), width=str(1240-2*inset),
                  height=str(820-2*inset), stroke='#926938', fill='none', **{'stroke-width': width})
for x in [24, 1216]:
    for y in [24, 796]:
        ET.SubElement(paper, 'path', d=f'M{x},{y-8}l8,8 -8,8 -8,-8Z', fill='#926938')
line(paper, 'M62 258H1178 M62 512H1178 M62 735H1178')
for x in (341, 620, 899):
    line(paper, f'M{x} 292V481 M{x} 543V702', '#ceb98c')

# A small composed landscape shows how separate marks work together.
scene = layer('landscape', 'Landscape study')
line(scene, 'M568 213C679 200 731 224 873 202S1048 208 1177 198', '#c4ae7d')
for i, (x, y, seed, scale) in enumerate([(760,175,5,2.1),(915,158,23,2.2),(835,177,2,2.8),
                                        (957,180,0,1.8),(883,185,12,2),(785,188,3,1.8)]):
    symbol(scene, f'range-{i+1}', 'mountains', seed, x, y, scale)
for i, x in enumerate([649,687,731,953,979,1018,1053,1124]):
    symbol(scene, f'foothill-{i+1}', 'hills', i, x, 187+9*(i%2), 1.8)
for i, (x, y) in enumerate([(600,208),(626,209),(666,211),(702,198),(724,210),(753,205),
                            (788,210),(930,193),(956,206),(990,205),(1013,209),(1076,195),
                            (1100,203),(1125,201),(1151,197)]):
    symbol(scene, f'woodland-{i+1}', 'forest', i, x, y, 1.8, conifers=680<x<1010)
line(scene, 'M854 183C833 197 919 198 879 211S823 220 786 234', '#619094', 3)

specimens = [
    ('I', 'Ridges', 'mountains', [4,3,7], 2.1, {}),
    ('II', 'High peaks', 'mountains', [1,2,5], 1.85, {'snowy': True}),
    ('III', 'Hills', 'hills', [0,6,3], 2.35, {}),
    ('IV', 'Broadleaf', 'forest', [0,3,4,11,7], 2.85, {}),
    ('V', 'Conifers', 'forest', [1,0,6,8,7], 2.85, {'conifers': True}),
    ('VI', 'Dunes', 'desert', [0,1,2], 2.1, {}),
    ('VII', 'Marsh', 'swamp', [0,1,2,3], 2.8, {}),
    ('VIII', 'Snow', 'snow', [0,1,2,3], 2.8, {}),
]
layers = [layer('sample-'+n.lower(), name) for n, name, *_ in specimens]
words_layer = layer('lettering', 'Lettering')
text('series', 'CARTOGRAPHIC STUDIES', 72, 96, 15, '#90502d', caps=True)
text('heading', 'Terrain in ink', 68, 173, 68)
text('subtitle', 'Eight variations in line and wash', 73, 213, 21, italic=True)
for i, (number, title, kind, seeds, scale, options) in enumerate(specimens):
    x, y = 201+279*(i%4), 296+231*(i//4)
    text(f'index-{i}', number, x, y+11, 16, '#9a532f', caps=True, center=True)
    text(f'name-{i}', title, x, y+171, 27, italic=i>=4, center=True)
    # Offset one-sided marks to centre the ink, not their leftmost vertex.
    offset = {'swamp': 6, 'snow': 7, 'desert': 15}.get(kind, 0)
    for j, seed in enumerate(seeds):
        span = 196 if kind == 'forest' else 178 if i == 1 else 155
        dx = (j/(len(seeds)-1)-.5)*span
        s = scale * ([.82,1,.91,1.07][j%4] if offset else 1)
        symbol(layers[i], f'{title.lower().replace(" ", "-")}-{j+1}', kind, seed,
               round(x+dx-s*offset), y+(119 if i==1 else 97)+(j%2)*7, round(s,2), **options)
text('footer', 'INK TERRAIN', 68, 770, 14, '#90502d', caps=True)
text('legend', 'Each mark is a separate group of editable paths.', 620, 771, 17, italic=True, center=True)
text('plate', 'PLATE  I', 1084, 770, 14, '#90502d', caps=True)

ids = [el.get('id') for el in sheet.iter() if 'id' in el.attrib]
assert len(ids) == len(set(ids))
ET.indent(sheet)
Path(__file__).with_name('terrain.svg').write_bytes(ET.tostring(sheet, encoding='utf-8', xml_declaration=True)+b'\n')
