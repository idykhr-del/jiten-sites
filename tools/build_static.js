// app.html（ハッシュで動く1ファイル版）から、検索エンジン向けに
// ページごとのHTML・sitemap.xml・robots.txt を書き出す。
// 使い方: node tools/build_static.js naze-sekaishi   （eigo-phrase も同じ）
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const site = process.argv[2];
if (!['naze-sekaishi', 'eigo-phrase'].includes(site)) { console.error('usage: node tools/build_static.js naze-sekaishi|eigo-phrase'); process.exit(2); }
const dir = path.join(__dirname, '..', site);
const tpl = fs.readFileSync(path.join(dir, 'app.html'), 'utf8');
const data = JSON.parse(fs.readFileSync(path.join(dir, 'data.json'), 'utf8'));
const cfg = JSON.parse(fs.readFileSync(path.join(dir, 'site.json'), 'utf8'));
const base = cfg.url.replace(/\/$/, '');
const code = [...tpl.matchAll(/<script>([\s\S]*?)<\/script>/g)].pop()[1];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

// ---- ページ一覧（route, 出力パス, title, description, 種類, 日付） ----
const pages = [];
if (site === 'naze-sekaishi') {
  const CS = { '古代': 'ancient', '中世': 'medieval', '近世': 'early-modern', '近代ヨーロッパ': 'modern-europe', 'アジア': 'asia' };
  pages.push({ r: 'home', p: '/', t: `${cfg.name}｜高校世界史の「なぜ？」がわかる解説サイト`, d: '高校世界史の出来事を「なぜ？」とその答えで解説。出来事どうしを「なぜ→だから」の矢印でつなぎ、年号を覚えなくても流れで理解できる世界史の解説サイトです。' });
  pages.push({ r: 'nenpyo', p: '/nenpyo/', t: `つながり年表｜${cfg.name}`, d: '世界史の出来事を年代順に並べ、それぞれが何につながったのかを一覧にした年表です。' });
  // 上部メニューは全カテゴリーへリンクするので、記事がまだないカテゴリーも「準備中」のページを作る（検索には出さない）
  for (const [c, slug] of Object.entries(CS))
    pages.push({ r: 'c-' + c, p: `/c/${slug}/`, t: `${c}の記事一覧｜${cfg.name}`, d: `世界史の${c}について、「なぜ？」に答える記事の一覧です。`, empty: !data.articles.some(a => a.cat === c) });
  for (const a of data.articles)
    pages.push({ r: 'q-' + a.id, p: `/q/${a.id}/`, t: `${a.q}【流れでわかる】｜${cfg.name}`, d: cut(a.a, 120), art: a, date: a.date, head: a.q });
  pages.push({ r: 'about', p: '/about/', t: `このサイトについて｜${cfg.name}`, d: `${cfg.name}の運営者と、サイトの考え方について。` });
  pages.push({ r: 'privacy', p: '/privacy/', t: `プライバシーポリシー｜${cfg.name}`, d: `${cfg.name}のプライバシーポリシー。` });
} else {
  const K = { 1: ['間違えやすい英語', 'mistakes'], 2: ['日本語・流行語', 'japanese'], 3: ['ネイティブ表現', 'native'] };
  pages.push({ r: 'home', p: '/', t: `${cfg.name}｜日常のひとことを英語にする英会話ブログ`, d: '日常のひとことや流行語を英語でどう言うかを、1記事1フレーズで紹介する英会話ブログ。ニュアンスの違いと例文、間違えやすいポイントがわかります。' });
  for (const [k, [n, slug]] of Object.entries(K)) if (data.pages.some(p => p.k === +k))
    pages.push({ r: 'c-' + k, p: `/c/${slug}/`, t: `${n}の記事一覧｜${cfg.name}`, d: `「${n}」カテゴリーの記事一覧です。` });
  for (const p of data.pages)
    pages.push({ r: 'p-' + p.id, p: `/p/${p.id}/`, t: `${p.t || p.q}｜${cfg.name}`, d: cut(p.lead, 120), art: p, date: p.date, head: p.t || p.q });
  pages.push({ r: 'about', p: '/about/', t: `運営者情報｜${cfg.name}`, d: `${cfg.name}の運営者情報。` });
  pages.push({ r: 'privacy', p: '/privacy/', t: `プライバシーポリシー｜${cfg.name}`, d: `${cfg.name}のプライバシーポリシー。` });
}

// ---- app.html のスクリプトを route ごとに実行して、本文HTMLを得る ----
function render(route) {
  const out = {};
  const el = id => ({ set innerHTML(v) { out[id] = v; }, get innerHTML() { return out[id] || ''; }, querySelectorAll: () => [], classList: { toggle() {} } });
  const ctx = {
    window: { STATIC: 1, ROUTE: route }, location: { hash: '' }, console,
    document: { getElementById: el, querySelectorAll: () => [], querySelector: () => null },
    addEventListener() {}, scrollTo() {},
    fetch: () => ({ then: f => { const r = f({ json: () => data }); return { then: g => { g(r); return { catch() {} }; }, catch() {} }; } }),
  };
  ctx.window.window = ctx.window;
  vm.runInNewContext(code.replace(/\bwindow\.(STATIC|ROUTE)\b/g, 'window.$1'), ctx);
  if (!out.app || /undefined|NaN|\[object/.test(out.app)) throw new Error('render failed: ' + route);
  return out;
}

// ---- 固定部分（ヘッダー・フッター）のリンクを実ページに ----
const linkMap = site === 'naze-sekaishi'
  ? h => h === '#home' ? '/' : h === '#nenpyo' ? '/nenpyo/' : h === '#about' ? '/about/' : h === '#privacy' ? '/privacy/' : h.startsWith('#c-') ? '/c/' + ({ '古代': 'ancient', '中世': 'medieval', '近世': 'early-modern', '近代ヨーロッパ': 'modern-europe', 'アジア': 'asia' })[h.slice(3)] + '/' : h
  : h => h === '#home' ? '/' : h === '#about' ? '/about/' : h === '#privacy' ? '/privacy/' : h;
const cutAt = tpl.lastIndexOf('<script>');
const shell = tpl.slice(0, cutAt).replace(/href="(#[^"]*)"/g, (m, h) => `href="${linkMap(h)}"`) + tpl.slice(cutAt);

function page(pg, out) {
  const url = base + pg.p;
  let head = `<meta name="description" content="${esc(pg.d)}">\n<link rel="canonical" href="${url}">\n<meta property="og:title" content="${esc(pg.t)}">\n<meta property="og:description" content="${esc(pg.d)}">\n<meta property="og:type" content="${pg.art ? 'article' : 'website'}">\n<meta property="og:url" content="${url}">\n<meta property="og:site_name" content="${esc(cfg.name)}">\n<meta name="twitter:card" content="summary">`;
  if (pg.empty) head += `\n<meta name="robots" content="noindex">`;
  if (pg.art) head += `\n<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'Article', headline: pg.head, description: pg.d, datePublished: pg.date, dateModified: pg.date, author: { '@type': 'Person', name: site === 'naze-sekaishi' ? 'ヒロ' : 'リュウト' }, publisher: { '@type': 'Organization', name: cfg.name }, mainEntityOfPage: url }).replace(/</g, '\\u003c')}</script>`;
  let h = shell.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(pg.t)}</title>\n${head}`);
  h = h.replace(/(<main[^>]*id="app"[^>]*>)[\s\S]*?(<\/main>)/, (m, a, b) => a + out.app + b);
  if (out.gn !== undefined) h = h.replace(/(<[a-z]+[^>]*id="gn"[^>]*>)[\s\S]*?(<\/[a-z]+>)/, (m, a, b) => a + out.gn + b);
  const i = h.lastIndexOf('<script>');
  return h.slice(0, i) + `<script>window.STATIC=1;window.ROUTE=${JSON.stringify(pg.r).replace(/</g, '\\u003c')};</script>\n` + h.slice(i);
}

// ---- 書き出し（以前の生成物を消してから） ----
for (const d of ['q', 'p', 'c', 'nenpyo', 'about', 'privacy']) fs.rmSync(path.join(dir, d), { recursive: true, force: true });
for (const pg of pages) {
  const f = path.join(dir, pg.p, 'index.html');
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, page(pg, render(pg.r)));
}
const today = new Date().toISOString().slice(0, 10);
fs.writeFileSync(path.join(dir, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  pages.filter(p => !p.empty && !['about', 'privacy'].includes(p.r)).map(p => `  <url><loc>${base + p.p}</loc><lastmod>${p.date || today}</lastmod></url>`).join('\n') + (site === 'naze-sekaishi' ? `\n  <url><loc>${base}/quiz/</loc><lastmod>${today}</lastmod></url>` : '') + `\n</urlset>\n`);
fs.writeFileSync(path.join(dir, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${base}/sitemap.xml\n`);
// クイズ（公開済みの記事だけから作る）も作り直し、サイトマップに載せる
if (site === 'naze-sekaishi') {
  const r = require('child_process').spawnSync('python3', [path.join(__dirname, 'build_quiz.py')], { stdio: 'inherit' });
  if (r.status !== 0) { console.error('build_quiz.py failed'); process.exit(1); }
}
console.log(`built ${pages.length} pages for ${site} (${base})`);
