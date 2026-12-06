# GALAXY – wstawia pliki językowe do gry.
# python3 build_lang.py index.html lang/   → każdy lang/{kod}.json trafia między znaczniki /*LANG:{kod}*/ … /*/LANG:{kod}*/
# Brakujący znacznik dla nowego języka dopisywany jest w obiekcie LANG (const LANG = { pl: …, en: … }).
import sys, os, re, json
html_path, lang_dir = sys.argv[1], sys.argv[2]
s = open(html_path, encoding='utf-8').read()
for fn in sorted(os.listdir(lang_dir)):
    if not fn.endswith('.json'): continue
    code = fn[:-5]
    data = json.load(open(os.path.join(lang_dir, fn), encoding='utf-8'))
    blob = '/*LANG:%s*/%s/*/LANG:%s*/' % (code, json.dumps(data, ensure_ascii=False, separators=(',', ':')), code)
    pat = re.compile(r'/\*LANG:%s\*/.*?/\*/LANG:%s\*/' % (code, code), re.S)
    if pat.search(s): s = pat.sub(lambda m: blob, s, count=1)
    else: s = s.replace('const LANG = { ', 'const LANG = { %s: %s, ' % (code, blob), 1)
    print(code, len(data), 'kluczy')
open(html_path, 'w', encoding='utf-8').write(s)
