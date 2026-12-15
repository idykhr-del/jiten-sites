"""「なぜで読む世界史」の公開済み記事（data.json）だけからクイズを作り、naze-sekaishi/quiz/index.html を書き出す。
作り置き（queue.json）は使わない。tools/build_static.js から毎回呼ばれる。
使い方: python3 tools/build_quiz.py
"""
import json, os, random
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
site = os.path.join(root, 'naze-sekaishi')
d = json.load(open(os.path.join(site, 'data.json')))
ev_by_id = {e['id']: e for e in d['events']}
E, L = {}, []
for a in d['articles']:
    for i in a['chain']:
        if i in ev_by_id:
            x = E.setdefault(i, dict(ev_by_id[i], articles=[]))
            if a['id'] not in x['articles']: x['articles'].append(a['id'])
    ch = set(a['chain'])
    L += [[f, t, a['id']] for f, t in d['links'] if f in ch and t in ch]
A = {a['id']: a for a in d['articles']}
rnd = random.Random(14)
def cat_of(eid): return A[E[eid]['articles'][0]]['cat']
same_cat = {}
for eid in E: same_cat.setdefault(cat_of(eid), []).append(eid)
def yy(y):
    if y.endswith('頃'): return y[:-1] + ('年頃' if y[-2].isdigit() else '頃')
    return y + '年' if y[-1].isdigit() else y
# the same event told in two articles under different names
SAME = {'ro2': 'rs2', 'rs2': 'ro2', 'ad2': 'ot5', 'ot5': 'ad2'}
def twin(x): return [SAME[x]] if SAME.get(x) in E else []
def near(pool, s, n, avoid):
    """Events closest in time to s, skipping avoided ids, their twins and duplicate titles."""
    titles = {E[y]['t'] for x in avoid for y in [x] + twin(x)}
    out = []
    for p in sorted(pool, key=lambda p: (abs(E[p]['s'] - s), rnd.random())):
        if p in avoid or E[p]['t'] in titles: continue
        titles |= {E[y]['t'] for y in [p] + twin(p)}; out.append(p)
        if len(out) == n: break
    return out
# links checked by hand as too weak to ask "what did X lead to?"
SKIP = {('e9', 'e10'), ('ir3', 'ir4')}
kids = {}
for x, y, _ in L: kids.setdefault(x, set()).add(y)
def downstream(e):
    seen, todo = set(), [e]
    while todo:
        for y in kids.get(todo.pop(), ()):
            if y not in seen: seen.add(y); todo.append(y)
    return seen
qs = []
done_pairs = set()
for f, t, aid in L:   # cause -> effect
    if (f, t) in SKIP or (f, t) in done_pairs: continue
    done_pairs.add((f, t))
    art = A[aid]; cat = art['cat']; sf, st = E[f]['s'], E[t]['s']
    # anything that follows from the cause, or comes after it in the same article, could read as a right answer
    later_in_chain = set()
    for a2 in E[f]['articles']:
        ch = A[a2]['chain']
        if f in ch: later_in_chain |= set(ch[ch.index(f) + 1:])
    effects = downstream(f) | later_in_chain
    effects |= {y for x in list(effects) for y in twin(x)}
    eff_titles = {E[x]['t'] for x in effects}
    # wrong answers: things that happened before the cause (cannot be its result),
    # plus one far later event from the same field, so the answer isn't simply "the later one"
    before = [e for e in same_cat[cat] if E[e]['s'] < sf and e not in effects and E[e]['t'] not in eff_titles]
    later = [e for e in same_cat[cat] if E[e]['s'] > st + 40 and e not in effects and E[e]['t'] not in eff_titles]
    wrong = near(later, st + 40, 1, [f, t])
    wrong += near(before, sf, 3 - len(wrong), [f, t] + wrong)
    if len(wrong) < 3: continue
    qs.append({'k': 'next', 'a': aid, 'cat': cat,
               'q': f"「{E[f]['t']}」（{yy(E[f]['y'])}）がきっかけとなって起きたできごとを、次のア〜エから一つ選びなさい。",
               'c': [E[t]['t']] + [E[w]['t'] for w in wrong],
               'x': [[f"きっかけ　{E[f]['t']}（{yy(E[f]['y'])}）", E[f]['d']],
                     [f"その後　{E[t]['t']}（{yy(E[t]['y'])}）", E[t]['d']]]})
for aid, art in A.items():   # which came first
    ch = [e for e in art['chain'] if e in E]
    pairs = set()
    for _ in range(6):
        if len(pairs) == 2: break
        a, b = rnd.sample(ch, 2)
        if int(E[a]['s']) == int(E[b]['s']) or frozenset((a, b)) in pairs: continue
        pairs.add(frozenset((a, b)))
        first, later = (a, b) if E[a]['s'] < E[b]['s'] else (b, a)
        qs.append({'k': 'order', 'a': aid, 'cat': art['cat'],
                   'q': '次の二つのできごとのうち、先に起きたのはどちらか。',
                   'c': [E[first]['t'], E[later]['t']],
                   'x': [[f"{E[first]['t']}（{yy(E[first]['y'])}）", E[first]['d']],
                         [f"{E[later]['t']}（{yy(E[later]['y'])}）", E[later]['d']]]})
asked = set()
for eid, e in E.items():   # description -> name
    if e['t'] in asked: continue
    asked |= {E[y]['t'] for y in [eid] + twin(eid)}
    art = A[e['articles'][0]]
    wrong = near(same_cat[art['cat']], e['s'], 3, [eid])
    if len(wrong) < 3: continue
    qs.append({'k': 'what', 'a': art['id'], 'cat': art['cat'],
               'q': '次の説明にあてはまるできごとを、ア〜エから一つ選びなさい。', 'd': e['d'],
               'c': [e['t']] + [E[w]['t'] for w in wrong],
               'x': [[f"{e['t']}（{yy(e['y'])}）", e['d']]]})
arts = {aid: {'q': a['q'], 'p': 1} for aid, a in A.items()}
html = open(os.path.join(root, 'tools', 'quiz_template.html')).read()
html = html.replace('/*DATA*/', 'const QS=' + json.dumps(qs, ensure_ascii=False) + ';const ARTS=' + json.dumps(arts, ensure_ascii=False) + ';')
os.makedirs(os.path.join(site, 'quiz'), exist_ok=True)
open(os.path.join(site, 'quiz', 'index.html'), 'w').write(html)
from collections import Counter
print('quiz:', len(qs), 'questions', dict(Counter(q['cat'] for q in qs)))
