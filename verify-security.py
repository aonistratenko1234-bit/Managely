from pathlib import Path
from html.parser import HTMLParser
import json
import re
import subprocess

root = Path(__file__).resolve().parent
html = (root / 'index.html').read_text(encoding='utf-8')
class CheckHTML(HTMLParser):
    def handle_starttag(self, tag, attrs):
        for name, value in attrs:
            assert not name.lower().startswith('on'), (tag, name)
        if tag == 'script':
            a = dict(attrs)
            assert a.get('src') or a.get('type') == 'application/json', a
CheckHTML().feed(html)
assert 'Content-Security-Policy' in html
registry = json.loads(re.search(r'<script type="application/json" id="subject-registry">([\s\S]*?)</script>', html)[1])
for subject_id, entry in registry.items():
    data = json.loads((root / entry['dataFile']).read_text(encoding='utf-8'))
    assert data['id'] == subject_id
    for ticket in data['tickets']:
        if ticket.get('image'):
            assert (root / ticket['image']['src']).is_file()
        if ticket.get('type') == 'parameterized':
            import math
            values = ticket['variant']['values']
            assert values and all(type(v) in (int, float) and math.isfinite(v) for v in values)
for name in ['app.js', 'boot.js', 'study-state.js', 'study-ui.js', 'sw.js', 'philosophy/sw.js']:
    subprocess.run(['node', '--check', str(root / name)], check=True)
print('Static checks passed')
