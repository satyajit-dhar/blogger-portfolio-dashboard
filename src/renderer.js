/* Turns the portfolio content (plain data) into the HTML visitors receive.
   No scripts are added to the public page: the output is static HTML only. */
var SDRender = (function () {
  'use strict';

  function esc(v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  // Only ordinary web, mail and phone links are allowed into the page.
  function url(v) {
    v = String(v == null ? '' : v).trim();
    if (/^(https?:|mailto:|tel:|#|\/)/i.test(v) && !/[\s<>"']/.test(v)) return esc(v);
    if (/^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/.test(v)) return v;
    return '';
  }
  function shown(list) { return (list || []).filter(function (x) { return x.show !== false; }); }
  function paras(text, cls) {
    return String(text || '').split(/\n\s*\n/).filter(function (t) { return t.trim(); }).map(function (t) {
      return '<p' + (cls ? ' class="' + cls + '"' : '') + '>' + esc(t.trim()).replace(/\n/g, '<br>') + '</p>';
    }).join('');
  }

  // Google serves these addresses resized and as WebP, so phones download small files.
  function sized(src, w) {
    if (/blogger\.googleusercontent\.com\/img\//.test(src)) return src.replace(/\/(?:[swh]\d+[^\/]*)\/([^\/]+)$/, '/w' + w + '-rw/$1');
    if (/lh3\.googleusercontent\.com\/d\/[\w-]+/.test(src)) return src.replace(/=.*$/, '') + '=w' + w + '-rw';
    return '';
  }
  function img(o, opt) {
    var src = url(o && o.src);
    if (!src) return '';
    var full = o.w || 1280, set = '';
    if (sized(o.src, 480)) {
      var steps = (opt.steps || [480, 800]).filter(function (w) { return w < full; });
      set = steps.map(function (w) { return url(sized(o.src, w)) + ' ' + w + 'w'; }).concat([(/lh3\./.test(o.src) ? url(sized(o.src, full)) : src) + ' ' + full + 'w']).join(', ');
    }
    return '<img alt="' + esc(o.alt) + '" src="' + (/lh3\./.test(o.src) ? url(sized(o.src, full)) : src) + '"' +
      (set ? ' srcset="' + set + '" sizes="' + opt.sizes + '"' : '') +
      (o.w ? ' width="' + (+o.w) + '"' : '') + (o.h ? ' height="' + (+o.h) + '"' : '') +
      (opt.eager ? ' fetchpriority="high"' : ' loading="lazy"') + ' decoding="async">';
  }

  var G = '#16a085', O = '#f2873b', M = '#d5f1e8';
  function ic(inner) { return '<svg aria-hidden="true" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">' + inner + '</svg>'; }
  var ICONS = {
    search: ic('<circle cx="27" cy="27" r="18" fill="' + M + '" stroke="' + G + '" stroke-width="3"/><path d="M40 40l15 15" stroke="' + G + '" stroke-linecap="round" stroke-width="5"/><path d="M18 30l6-7 5 4 7-9" fill="none" stroke="' + O + '" stroke-linecap="round" stroke-width="3"/>'),
    social: ic('<rect fill="' + M + '" height="40" rx="8" stroke="' + G + '" stroke-width="3" width="52" x="6" y="8"/><path d="M22 48l-6 10 16-10" fill="' + G + '"/><circle cx="22" cy="28" r="4" fill="' + O + '"/><circle cx="34" cy="28" r="4" fill="' + G + '"/><circle cx="46" cy="28" r="4" fill="' + G + '"/>'),
    chart: ic('<rect fill="' + M + '" height="44" rx="5" width="54" x="5" y="10"/><rect fill="' + G + '" height="18" rx="2" width="8" x="15" y="30"/><rect fill="' + G + '" height="26" rx="2" width="8" x="28" y="22"/><rect fill="' + O + '" height="34" rx="2" width="8" x="41" y="14"/>'),
    pin: ic('<path d="M32 6a20 20 0 0 1 20 20c0 15-20 32-20 32S12 41 12 26A20 20 0 0 1 32 6Z" fill="' + M + '" stroke="' + G + '" stroke-width="3"/><circle cx="32" cy="26" r="7" fill="' + O + '"/>'),
    mail: ic('<rect fill="' + M + '" height="38" rx="5" stroke="' + G + '" stroke-width="3" width="52" x="6" y="13"/><path d="M8 17l24 18 24-18" fill="none" stroke="' + O + '" stroke-linejoin="round" stroke-width="3"/>'),
    pen: ic('<path d="M12 52l4-14L42 12l10 10-26 26-14 4Z" fill="' + M + '" stroke="' + G + '" stroke-linejoin="round" stroke-width="3"/><path d="M36 18l10 10" stroke="' + O + '" stroke-width="3"/>'),
    globe: ic('<circle cx="32" cy="32" r="24" fill="' + M + '" stroke="' + G + '" stroke-width="3"/><path d="M8 32h48M32 8c9 8 9 40 0 48M32 8c-9 8-9 40 0 48" fill="none" stroke="' + O + '" stroke-width="3"/>'),
    cart: ic('<path d="M8 12h8l6 28h26l6-20H20" fill="' + M + '" stroke="' + G + '" stroke-linejoin="round" stroke-width="3"/><circle cx="26" cy="50" r="4" fill="' + O + '"/><circle cx="44" cy="50" r="4" fill="' + O + '"/>')
  };
  var STRIP = {
    d1: '<rect fill="#17233a" height="260" width="480"/><path d="M40 200l80-60 70 34 90-92 70 50 90-70" fill="none" stroke="#55d6b3" stroke-width="6"/><text fill="#c7d2db" font-family="Arial" font-size="16" x="40" y="44">Demo dashboard</text>',
    d2: '<rect fill="#16a085" height="260" width="480"/><g fill="#fff" opacity=".9"><rect height="70" width="44" x="70" y="150"/><rect height="110" width="44" x="140" y="110"/><rect height="150" width="44" x="210" y="70"/><rect height="95" width="44" x="280" y="125"/><rect height="130" width="44" x="350" y="90"/></g><text fill="#fff" font-family="Arial" font-size="16" x="40" y="44">Demo campaign report</text>',
    d3: '<rect fill="#f2873b" height="260" width="480"/><circle cx="240" cy="145" r="78" fill="none" stroke="#fff" stroke-width="30"/><path d="M240 67a78 78 0 0 1 74 54" fill="none" stroke="#17233a" stroke-width="30"/><text fill="#fff" font-family="Arial" font-size="16" x="40" y="44">Demo audience chart</text>'
  };
  var ART = {
    line: '<rect fill="#f1faf7" height="220" width="400"/><path d="M30 170l80-40 70 22 90-80 100-34" fill="none" stroke="#16a085" stroke-width="6"/>',
    bars: '<rect fill="#fff1e6" height="220" width="400"/><g fill="#f2873b"><rect height="60" width="40" x="60" y="130"/><rect height="95" width="40" x="130" y="95"/><rect height="125" width="40" x="200" y="65"/><rect height="150" width="40" x="270" y="40"/></g>',
    ring: '<rect fill="#17233a" height="220" width="400"/><circle cx="200" cy="110" r="62" fill="none" stroke="#55d6b3" stroke-width="24"/><path d="M200 48a62 62 0 0 1 59 43" fill="none" stroke="#f2873b" stroke-width="24"/>'
  };
  ART.site = '<rect fill="#f1faf7" height="220" width="400"/><rect fill="#fff" height="150" rx="8" stroke="#16a085" stroke-width="3" width="250" x="75" y="35"/><path d="M75 62h250" stroke="#16a085" stroke-width="3"/><g fill="#f2873b"><circle cx="90" cy="49" r="4"/><circle cx="104" cy="49" r="4"/></g><rect fill="#d5f1e8" height="46" width="218" x="91" y="76"/><g fill="#a7e3d0"><rect height="36" width="64" x="91" y="134"/><rect height="36" width="64" x="168" y="134"/><rect height="36" width="64" x="245" y="134"/></g>';
  ART.store = '<rect fill="#fff1e6" height="220" width="400"/><path d="M120 60h24l18 78h94l20-54H150" fill="none" stroke="#f2873b" stroke-linejoin="round" stroke-width="7"/><g fill="#17233a"><circle cx="178" cy="164" r="11"/><circle cx="240" cy="164" r="11"/></g>';
  function svgBox(w, h, inner) { return '<svg aria-hidden="true" preserveAspectRatio="xMidYMid slice" viewBox="0 0 ' + w + ' ' + h + '" xmlns="http://www.w3.org/2000/svg">' + inner + '</svg>'; }

  function head(o) { return '<div class="center"><span class="eyebrow">' + esc(o.eyebrow) + '</span><h2>' + esc(o.title) + '</h2></div>'; }

  function factNumber(d, f) {
    var certs = shown(d.certs.items);
    switch (f.count) {
      case 'google': return certs.filter(function (c) { return /google/i.test(c.issuer); }).length;
      case 'certs': return certs.length;
      case 'jobs': return shown(d.experience.items).length;
      case 'cases': return shown(d.work.items).filter(function (c) { return c.kind === 'real'; }).length;
      default: return f.number;
    }
  }

  function hero(d) {
    var h = d.hero;
    return '<section class="hero"><div class="wrap hero-in"><div class="hero-text"><span class="eyebrow">' + esc(h.eyebrow) + '</span>' +
      '<h1><span>' + esc(h.name) + ',</span><span>' + esc(h.role) + '</span></h1>' + paras(h.intro) +
      '<div class="hero-actions"><a class="btn btn-solid" href="#work">' + esc(h.button1) + '</a><a class="btn btn-line" href="#contact">' + esc(h.button2) + '</a></div></div>' +
      (h.photo && h.photo.src ? '<div class="hero-photo"><svg aria-hidden="true" class="hero-blob" viewBox="0 0 480 480" xmlns="http://www.w3.org/2000/svg"><path d="M70 250C50 150 130 60 250 60c110 0 190 80 180 190-10 120-90 200-200 195C140 440 85 340 70 250Z" fill="#d5f1e8"/><path d="M120 300c-20-70 40-150 120-150s150 60 130 160c-14 72-80 110-140 104-52-5-94-52-110-114Z" fill="#a7e3d0"/></svg>' +
      img(h.photo, { sizes: '(max-width:699px) 300px, 420px', steps: [480, 640], eager: true }) + '</div>' : '') + '</div></section>';
  }
  function services(d) {
    var s = d.services; if (s.show === false) return '';
    return '<section class="section" id="services"><div class="wrap">' + head(s) + '<div class="services">' + shown(s.items).map(function (x) {
      return '<article class="card">' + (ICONS[x.icon] || ICONS.chart) + '<h3>' + esc(x.title) + '</h3>' + paras(x.text) + '</article>';
    }).join('') + '</div></div></section>';
  }
  function strip(d) {
    var s = d.strip, items = shown(s.items); if (s.show === false || !items.length) return '';
    var allDemo = items.every(function (x) { return !(x.image && x.image.src); });
    return '<div class="strip"' + (allDemo ? ' aria-hidden="true"' : '') + '>' + items.map(function (x, i) {
      return (x.image && x.image.src) ? img(x.image, { sizes: '(max-width:600px) 85vw, 33vw' }) : svgBox(480, 260, STRIP[x.demo] || STRIP['d' + (i % 3 + 1)]);
    }).join('') + '</div>';
  }
  function about(d) {
    var a = d.about; if (a.show === false) return '';
    return '<section class="section" id="about"><div class="wrap about-grid"><div><span class="eyebrow">' + esc(a.eyebrow) + '</span><h2>' + esc(a.title) + '</h2>' + paras(a.text) +
      '<a class="btn btn-solid" href="#experience">' + esc(a.button) + '</a></div><div class="facts">' + shown(a.facts).map(function (f) {
        return '<div><div class="fact-top"><div class="fact-icon">' + esc(factNumber(d, f)) + '</div><h3>' + esc(f.title) + '</h3></div>' + paras(f.text) + '</div>';
      }).join('') + '</div></div></section>';
  }
  function experience(d) {
    var e = d.experience; if (e.show === false) return '';
    return '<section class="section" id="experience"><div class="wrap">' + head(e) + '<div class="exp-list">' + shown(e.items).map(function (x) {
      return '<article class="exp"><div class="exp-date">' + esc(x.start) + ' – ' + esc(x.current ? 'Present' : x.end) + '</div><div><h3>' + esc(x.role) + '</h3><span class="exp-org">' + esc(x.org) + '</span>' + paras(x.text) + '</div></article>';
    }).join('') + '</div></div></section>';
  }
  function process(d) {
    var p = d.process; if (p.show === false) return '';
    return '<section class="section process" id="process"><div class="wrap">' + head(p) + '<div class="process-grid"><div>' + shown(p.items).map(function (x, i) {
      return '<div class="step"><div class="num n' + (i % 3 + 1) + '">' + ('0' + (i + 1)).slice(-2) + '</div><div><h3>' + esc(x.title) + '</h3>' + paras(x.text) + '</div></div>';
    }).join('') + '</div><svg aria-label="Illustration of a growing campaign" role="img" viewBox="0 0 480 360" xmlns="http://www.w3.org/2000/svg"><path d="M50 200C40 90 150 30 260 40c110 10 190 90 170 190-18 90-120 110-210 100C130 320 58 290 50 200Z" fill="#d5f1e8"/><rect fill="#fff" height="180" rx="12" stroke="#16a085" stroke-width="4" width="260" x="110" y="90"/><rect fill="#a7e3d0" height="50" width="34" x="145" y="190"/><rect fill="#55d6b3" height="80" width="34" x="195" y="160"/><rect fill="#16a085" height="105" width="34" x="245" y="135"/><rect fill="#f2873b" height="125" width="34" x="295" y="115"/><path d="M90 310h300" stroke="#17233a" stroke-linecap="round" stroke-width="6"/></svg></div></div></section>';
  }
  var CAT = { marketing: 'Marketing', website: 'Website', ecommerce: 'E-commerce' }, SVC_CAT = { grow: 'marketing', build: 'website', run: 'ecommerce' };
  function slug(t) { return String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function svcHref(x, links) {
    var u = links && links[x.id] && links[x.id].url;
    return url(u ? u.replace(/^https?:\/\/[^\/]+/, '') : '/p/' + slug(x.title) + '.html');
  }
  function doorCard(x, links) {
    return '<a class="card door" data-svc="' + esc(x.id) + '" href="' + svcHref(x, links) + '">' + (ICONS[x.icon] || ICONS.chart) + '<span class="eyebrow">' + esc(x.word) + '</span><h3>' + esc(x.title) + '</h3>' + paras(x.short) + '<span class="more">See how I can help</span></a>';
  }
  function doors(d, links) {
    var s = d.svc, items = s ? shown(s.items) : []; if (!s || s.show === false || !items.length) return '';
    return '<section class="section doors-band" id="help"><div class="wrap">' + head(s) + '<div class="doors">' + items.map(function (x) { return doorCard(x, links); }).join('') + '</div>' + (d.hire && d.hire.show !== false ? '<p class="center" style="margin:30px auto 0"><a class="visit" data-svc="hire" href="' + hireHref(links) + '">See my packages and prices</a></p>' : '') + '</div></section>';
  }
  var KIND = { demo: 'Demo', learning: 'Learning project', real: 'Case study' };
  function list(t) { return String(t || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean); }
  function chips(t) { var l = list(t); return l.length ? '<ul class="tools">' + l.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : ''; }
  function beforeAfter(x) {
    var both = [['Before', x.before], ['After', x.after]].filter(function (p) { return p[1] && p[1].src; });
    return both.length ? '<div class="ba">' + both.map(function (p) { return '<figure>' + img(p[1], { sizes: '(max-width:699px) 86vw, 500px' }) + '<figcaption>' + p[0] + '</figcaption></figure>'; }).join('') + '</div>' : '';
  }
  function details(x) {
    var pics = beforeAfter(x);
    var rows = (x.results || []).filter(function (r) { return r.label; });
    var blocks = [['The business', x.client], ['The problem', x.problem], ['What I did', x.did]].filter(function (b) { return b[1]; });
    if (x.kind === 'demo' || (!rows.length && !blocks.length && !x.lessons && !pics)) return '';
    return '<details class="cs"><summary>Read the case study</summary>' +
      (x.dates || x.platform ? '<p class="cs-meta">' + esc([x.platform, x.dates].filter(Boolean).join(' · ')) + '</p>' : '') + pics +
      blocks.map(function (b) { return '<h4>' + b[0] + '</h4>' + paras(b[1]); }).join('') +
      (rows.length ? '<h4>Results</h4><table><tr><th scope="col">Measure</th><th scope="col">Before</th><th scope="col">After</th></tr>' + rows.map(function (r) { return '<tr><td>' + esc(r.label) + '</td><td>' + esc(r.before) + '</td><td>' + esc(r.after) + '</td></tr>'; }).join('') + '</table>' : '') +
      (x.lessons ? '<h4>What I learned</h4>' + paras(x.lessons) : '') + (list(x.tools).length ? '<h4>Tools</h4>' + chips(x.tools) : '') + (x.credits ? '<p class="cs-meta">' + esc(x.credits) + '</p>' : '') + '</details>';
  }
  function projects(items) {
    return '<div class="work">' + items.map(function (x) {
      var link = /^https:/i.test(x.link || '') ? url(x.link) : '';
      var pic = (x.image && x.image.src) ? img(x.image, { sizes: '(max-width:699px) 92vw, 360px' }) : svgBox(400, 220, ART[x.art] || ART.line);
      return '<article class="work-card" data-cat="' + esc(x.cat || 'marketing') + '">' + pic + '<div class="work-body"><span class="demo-tag">' + esc(x.kind === 'demo' ? 'Demo' : (x.tag || (x.kind === 'real' && CAT[x.cat]) || KIND[x.kind])) + '</span><h3>' + esc(x.title) + '</h3>' + paras(x.text) +
        (x.role && x.kind !== 'demo' ? '<p class="cs-meta role">My role: ' + esc(x.role) + '</p>' : '') + (link ? '<a class="visit" href="' + link + '" rel="noopener noreferrer" target="_blank">Visit website</a>' : '') + details(x) + '</div></article>';
    }).join('') + '</div>';
  }
  function work(d) {
    var w = d.work, items = shown(w.items); if (w.show === false || !items.length) return '';
    var cats = Object.keys(CAT).filter(function (c) { return items.some(function (x) { return (x.cat || 'marketing') === c; }); });
    // The filter works with CSS only, so visitors need no script for it.
    var filter = cats.length > 1 ? '<div class="filter" role="radiogroup" aria-label="Show projects">' + [['all', 'All']].concat(cats.map(function (c) { return [c, CAT[c]]; })).map(function (c, i) {
      return '<label><input' + (i ? '' : ' checked') + ' id="f-' + c[0] + '" name="pf" type="radio">' + c[1] + '</label>';
    }).join('') + '</div>' : '';
    return '<section class="section" id="work"><div class="wrap">' + head(w) + filter + projects(items) + '</div></section>';
  }
  function mailTo(d, subject) { return 'mailto:' + esc(d.contact.email) + (subject ? '?subject=' + encodeURIComponent(subject).replace(/'/g, '%27') : ''); }
  function page(d, x, links) {
    LINKS = links || {};
    var cat = SVC_CAT[x.id], mine = d.work.show === false ? [] : shown(d.work.items).filter(function (p) { return p.kind !== 'demo' && p.cat === cat; });
    var pts = (x.points || []).filter(function (p) { return p.label; }), steps = (x.steps || []).filter(function (p) { return p.label; }), others = shown(d.svc.items).filter(function (o) { return o.id !== x.id; });
    return '<section class="svc-hero" data-sd="' + esc(x.id) + '"><div class="wrap">' + (ICONS[x.icon] || '') + '<span class="eyebrow">' + esc(x.word) + ': ' + esc(x.title) + '</span><h1>' + esc(x.headline || x.title) + '</h1>' + paras(x.intro) +
      '<div class="hero-actions"><a class="btn btn-solid" href="' + mailTo(d, x.title + ' enquiry') + '">' + esc(d.contact.button || 'Email Me') + '</a><a class="btn btn-line" href="/#work">See my projects</a></div></div></section>' +
      (pts.length ? '<section class="section"><div class="wrap">' + head({ eyebrow: 'What I Do', title: 'How I can help' }) + '<div class="services">' + pts.map(function (p) { return '<article class="card"><h3>' + esc(p.label) + '</h3>' + paras(p.text) + '</article>'; }).join('') + '</div>' + (list(x.tools).length ? '<div class="center tools-box"><h3>Tools I use</h3>' + chips(x.tools) + '</div>' : '') + '</div></section>' : '') +
      (steps.length ? '<section class="section process"><div class="wrap">' + head({ eyebrow: 'How I Work', title: 'What happens when you hire me' }) + '<div class="exp-list">' + steps.map(function (p, i) { return '<div class="step"><div class="num n' + (i % 3 + 1) + '">' + ('0' + (i + 1)).slice(-2) + '</div><div><h3>' + esc(p.label) + '</h3>' + paras(p.text) + '</div></div>'; }).join('') + '</div></div></section>' : '') +
      (mine.length ? '<section class="section"><div class="wrap">' + head({ eyebrow: 'My Work', title: 'Related projects' }) + projects(mine) + '</div></section>' : '') +
      (others.length ? '<section class="section doors-band"><div class="wrap">' + head({ eyebrow: 'More', title: 'Other ways I can help' }) + '<div class="doors two">' + others.map(function (o) { return doorCard(o, links); }).join('') + '</div></div></section>' : '') +
      contact(d, x.title + ' enquiry');
  }
  // Prices are typed as "Rs 1,999" so the stored data stays plain; visitors see the rupee sign.
  function rs(t) { return esc(t).replace(/\bRs\.? ?(?=\d)/g, '&#8377;'); }
  function waLink(d, msg) {
    var n = String((d.hire && d.hire.whatsapp) || '').replace(/\D/g, '');
    if (n.length === 10) n = '91' + n;
    return n.length >= 11 ? 'https://wa.me/' + n + (msg ? '?text=' + encodeURIComponent(msg).replace(/'/g, '%27') : '') : '';
  }
  var HIRE_CSS = '<style>' +
    '.hp-trust{display:grid;grid-template-columns:repeat(4,1fr);gap:18px;margin-top:34px}.hp-trust div{padding:18px;background:#fff;border:1px solid var(--line);border-radius:12px}.hp-trust b{display:block;color:var(--ink);font-family:Rubik,Arial,sans-serif;font-weight:600}.hp-trust p{margin:4px 0 0;font-size:15px;line-height:1.5}' +
    '.hp-offer{margin:0 auto;max-width:860px;padding:18px 22px;border-radius:12px;background:#fff1e6;color:#7a3c12;font-weight:600;text-align:center}' +
    '.hp-group{padding:64px 0 8px}.hp-group .center{margin-bottom:34px}.hp-group .center p{margin-top:10px}' +
    '.hp-plans{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:22px;align-items:stretch}.hp-plans.two{max-width:820px;margin:0 auto}' +
    '.hp-plan{position:relative;display:flex;flex-direction:column;padding:28px}.hp-plan.top{border:2px solid var(--green)}' +
    '.hp-badge{position:absolute;top:-13px;left:24px;padding:2px 12px;border-radius:20px;background:var(--orange);color:#fff;font-size:13px;font-weight:600}' +
    '.hp-price{margin:10px 0 2px;font:700 34px Rubik,Arial,sans-serif;color:var(--ink)}.hp-price small{font-size:15px;font-weight:500;color:var(--text)}' +
    '.hp-time{font-size:14px;font-weight:600;color:var(--green-dark)}' +
    '.hp-plan ul{margin:16px 0 22px;padding:0;list-style:none;font-size:15px;line-height:1.55}.hp-plan li{position:relative;padding:5px 0 5px 24px}.hp-plan li:before{content:"";position:absolute;left:2px;top:12px;width:11px;height:6px;border:solid var(--green);border-width:0 0 2px 2px;transform:rotate(-45deg)}' +
    '.hp-plan .btn{margin-top:auto;text-align:center}' +
    '.hp-table{width:100%;max-width:820px;margin:0 auto;border-collapse:collapse;background:#fff;border:1px solid var(--line);border-radius:12px;overflow:hidden}.hp-table td{padding:13px 18px;border-top:1px solid var(--line)}.hp-table tr:first-child td{border-top:0}.hp-table td:last-child{text-align:right;font-weight:600;color:var(--ink);white-space:nowrap}' +
    '.hp-note{max-width:820px;margin:18px auto 0;font-size:15px}' +
    '.hp-faq{max-width:820px;margin:0 auto}.hp-faq details{border-top:1px solid var(--line);padding:16px 0}.hp-faq details:last-child{border-bottom:1px solid var(--line)}.hp-faq summary{cursor:pointer;font:600 18px Rubik,Arial,sans-serif;color:var(--ink)}.hp-faq p{margin-top:8px}' +
    '@media (max-width:900px){.hp-trust{grid-template-columns:1fr 1fr}}' +
    '@media (max-width:699px){.hp-trust{grid-template-columns:1fr;gap:10px}.hp-group{padding:44px 0 4px}.hp-plans{grid-template-columns:1fr}.hp-table td{padding:11px 12px;font-size:15px}.hp-table td:last-child{white-space:normal}}' +
    '</style>';
  var HIRE_GROUPS = [['web', 'Websites', 'webText'], ['store', 'Online stores', 'storeText'], ['monthly', 'Monthly plans', 'monthlyText']];
  function hire(d, links) {
    LINKS = links || {};
    var h = d.hire, wa = waLink(d, 'Hi, I saw your packages and would like to talk about my business.');
    var mail = d.contact.email ? mailTo(d, 'Hire me enquiry') : '';
    var pts = (h.points || []).filter(function (p) { return p.label; }), adds = (h.addons || []).filter(function (p) { return p.label; }), faq = (h.faq || []).filter(function (p) { return p.label; });
    var plans = shown(h.plans).filter(function (p) { return p.name; });
    function card(p) {
      var ask = waLink(d, 'Hi, I am interested in the ' + p.name + ' package.') || mailTo(d, p.name + ' enquiry');
      var lines = String(p.text || '').split('\n').map(function (t) { return t.trim(); }).filter(Boolean);
      return '<article class="card hp-plan' + (p.badge ? ' top' : '') + '">' + (p.badge ? '<span class="hp-badge">' + rs(p.badge) + '</span>' : '') + '<h3>' + esc(p.name) + '</h3>' +
        '<div class="hp-price">&#8377;' + esc(p.price) + ((h.gst || p.unit) ? ' <small>' + esc([h.gst, p.unit].filter(Boolean).join(', ')) + '</small>' : '') + '</div>' + (p.time ? '<div class="hp-time">' + esc(p.time) + '</div>' : '') +
        (lines.length ? '<ul>' + lines.map(function (t) { return '<li>' + rs(t) + '</li>'; }).join('') + '</ul>' : '') +
        '<a class="btn ' + (p.badge ? 'btn-solid' : 'btn-line') + '" href="' + url(ask) + '"' + (/^https/.test(ask) ? ' rel="noopener noreferrer" target="_blank"' : '') + '>Ask about this</a></article>';
    }
    return '<section class="svc-hero" data-sd="hire">' + HIRE_CSS + '<div class="wrap">' + ICONS.cart + '<span class="eyebrow">' + esc(h.title || 'Hire Me') + '</span><h1>' + esc(h.headline) + '</h1>' + paras(h.intro) +
      '<div class="hero-actions">' + (wa ? '<a class="btn btn-solid" href="' + url(wa) + '" rel="noopener noreferrer" target="_blank">Chat on WhatsApp</a>' : '') + (mail ? '<a class="btn btn-line" href="' + mail + '">' + esc(d.contact.button || 'Email Me') + '</a>' : '') + '</div>' +
      (pts.length ? '<div class="hp-trust">' + pts.map(function (p) { return '<div><b>' + esc(p.label) + '</b>' + paras(p.text) + '</div>'; }).join('') + '</div>' : '') + '</div></section>' +
      (h.offer ? '<div class="wrap" style="padding-top:40px"><p class="hp-offer">' + rs(h.offer) + '</p></div>' : '') +
      HIRE_GROUPS.map(function (g) {
        var mine = plans.filter(function (p) { return (p.group || 'web') === g[0]; }); if (!mine.length) return '';
        return '<section class="hp-group" id="hp-' + g[0] + '"><div class="wrap"><div class="center"><h2>' + g[1] + '</h2>' + paras(h[g[2]]) + '</div><div class="hp-plans' + (mine.length === 2 ? ' two' : '') + '">' + mine.map(card).join('') + '</div></div></section>';
      }).join('') +
      (adds.length || h.costs ? '<section class="section"><div class="wrap">' + head({ eyebrow: 'Extras', title: 'Small jobs and add-ons' }) + (adds.length ? '<table class="hp-table">' + adds.map(function (a) { return '<tr><td>' + rs(a.label) + '</td><td>' + rs(a.text) + '</td></tr>'; }).join('') + '</table>' : '') + (h.costs ? '<p class="hp-note">' + rs(h.costs) + '</p>' : '') + '</div></section>' : '') +
      (faq.length ? '<section class="section process"><div class="wrap">' + head({ eyebrow: 'Questions', title: 'Before you hire me' }) + '<div class="hp-faq">' + faq.map(function (q) { return '<details><summary>' + esc(q.label) + '</summary>' + paras(q.text) + '</details>'; }).join('') + '</div></div></section>' : '') +
      contact(d, 'Hire me enquiry', true);
  }
  var LINKS = {};
  function hireHref(links) { var u = links && links.hire && links.hire.url; return u ? url(u.replace(/^https?:\/\/[^\/]+/, '')) : '/p/hire-me.html'; }
  function certs(d) {
    var c = d.certs, items = shown(c.items); if (c.show === false || !items.length) return '';
    return '<section class="section cert-band" id="certifications"><div class="wrap">' + head(c) + '<div class="certs">' + items.map(function (x) {
      var name = esc(x.name), link = /^https?:/i.test(x.link || '') ? url(x.link) : '';
      return '<div class="cert"><h3>' + (link ? '<a href="' + link + '" rel="noopener noreferrer" target="_blank">' + name + '</a>' : name) + '</h3><span>' + esc([x.issuer, x.year].filter(Boolean).join(', ')) + '</span></div>';
    }).join('') + '</div></div></section>';
  }
  function contact(d, subject, onHire) {
    var prices = !onHire && d.hire && d.hire.show !== false ? '<a class="btn btn-line" data-svc="hire" href="' + hireHref(LINKS) + '">See packages and prices</a>' : '';
    var ask = !subject && d.contact.ask !== false && d.contact.email && d.svc && d.svc.show !== false ? shown(d.svc.items) : [];
    var c = d.contact, mail = esc(c.email), tel = String(c.phone || '').replace(/[^\d+]/g, '');
    return '<section class="section contact" id="contact"><div class="wrap"><span class="eyebrow">' + esc(c.eyebrow) + '</span><h2>' + esc(c.title) + '</h2>' + paras(c.text) +
      (ask.length ? '<div class="ask"><span>I need help with</span>' + ask.map(function (x) { return '<a href="' + mailTo(d, x.title + ' enquiry') + '">' + esc(x.title) + '</a>'; }).join('') + '</div>' : '') + '<div class="contact-actions">' +
      (mail ? '<a class="btn btn-solid" href="' + mailTo(d, subject) + '">' + esc(c.button) + '</a>' : '') + prices +
      (url(c.linkedin) ? '<a class="btn btn-line" href="' + url(c.linkedin) + '" rel="noopener noreferrer" target="_blank">LinkedIn</a>' : '') + '</div>' +
      (mail ? '<a class="mail" href="mailto:' + mail + '">' + mail + '</a>' : '') +
      (tel && c.showPhone !== false ? '<a class="mail" href="tel:' + esc(tel) + '">' + esc(c.phone) + '</a>' : '') + '</div></section>';
  }

  function render(d, links) {
    LINKS = links || {};
    // Projects move up once there is a real one to show.
    var top = shown(d.work.items).some(function (x) { return x.kind === 'real'; });
    return [hero(d), doors(d, links), top ? work(d) : '', services(d), strip(d), about(d), experience(d), process(d), top ? '' : work(d), certs(d), contact(d)].filter(Boolean).join('\n');
  }
  return { render: render, page: page, hire: hire, slug: slug, factNumber: factNumber, sized: sized, esc: esc, icons: ICONS, safeUrl: url };
})();
if (typeof module !== 'undefined') module.exports = SDRender;
