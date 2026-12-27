(function () {
  'use strict';
  var CFG = window.SDX_CONFIG, R = window.SDRender, DEF = window.SDX_DEFAULT;
  var root = document.getElementById('sdx');
  var LIVE = !!CFG.clientId && location.hostname === CFG.host;
  var KEY = 'sdx-practice-v1';
  var esc = R.esc;
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  var S = { draft: null, published: null, publishedAt: '', history: [], media: [], page: 'home', open: {}, device: 'phone', preview: window.innerWidth > 1180, undo: null, saving: '', rev: 0, links: {}, pvPage: null };

  /* ---------- Where content is kept ---------- */
  var Practice = {
    load: function () { var o = null; try { o = JSON.parse(localStorage.getItem(KEY)); } catch (e) { } return Promise.resolve(o); },
    save: function (o) { try { localStorage.setItem(KEY, JSON.stringify(o)); return Promise.resolve(); } catch (e) { return Promise.reject(new Error('This browser has no room left. Remove some practice images.')); } },
    publish: function () { return Promise.resolve(); },
    pages: function () { return Promise.resolve(S.links); },
    upload: function (blob) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = no; r.readAsDataURL(blob); }); }
  };

  var token = null, client = null, ids = { data: null, home: null, folder: null };
  function api(u, opt) {
    opt = opt || {}; opt.headers = Object.assign({ Authorization: 'Bearer ' + token }, opt.headers || {});
    return fetch(u, opt).then(function (r) {
      if (r.status === 401) { token = null; throw new Error('Your sign-in expired. Please sign in again. Your changes are safe on this screen.'); }
      if (!r.ok) return r.json().catch(function () { return {}; }).then(function (j) { throw new Error((j.error && j.error.message) || 'Google returned an error (' + r.status + ').'); });
      return r.status === 204 ? null : r.json();
    });
  }
  var BL = 'https://www.googleapis.com/blogger/v3/blogs/' + CFG.blogId + '/posts';
  function body(o) { return { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) }; }
  // Listed without a label filter: a filter that skips drafts would look like "no data" and start a second copy.
  function find(label) {
    return api(BL + '?status=LIVE&status=DRAFT&view=ADMIN&fetchBodies=false&maxResults=100').then(function (j) {
      var p = (j.items || []).filter(function (x) { return (x.labels || []).indexOf(label) > -1; })[0];
      return p ? api(BL + '/' + p.id + '?view=ADMIN') : null;
    });
  }
  function readData(post) {
    if (!post) return null;
    var el = new DOMParser().parseFromString(post.content, 'text/html').querySelector('pre');
    try { return JSON.parse(el.textContent); } catch (e) { throw new Error('The saved dashboard data could not be read. Nothing was changed.'); }
  }
  var Live = {
    load: function () { return find('sd-data').then(function (p) { ids.data = p && p.id; return readData(p); }); },
    save: function (o) {
      var check = ids.data ? api(BL + '/' + ids.data + '?view=ADMIN').then(function (p) {
        var cur = readData(p); if (cur && cur.rev !== o.rev - 1) throw new Error('Newer changes were saved from another device. Reload the dashboard to see them.');
      }) : Promise.resolve();
      return check.then(function () {
        var post = { title: 'Dashboard data (keep as draft)', labels: ['sd-data'], content: '<pre class="sd-data">' + esc(JSON.stringify(o)) + '</pre>' };
        if (ids.data) return api(BL + '/' + ids.data, Object.assign(body(post), { method: 'PATCH' }));
        return api(BL + '?isDraft=true', body(post)).then(function (p) { ids.data = p.id; });
      });
    },
    publish: function (html) {
      var post = { title: CFG.siteName + ' | Portfolio content', labels: ['sd-home'], content: html, published: new Date().toISOString() };
      return find('sd-home').then(function (p) {
        if (!p) return api(BL + '?isDraft=false', body(post));
        return api(BL + '/' + p.id, Object.assign(body(post), { method: 'PATCH' })).then(function () { if (p.status === 'DRAFT') return api(BL + '/' + p.id + '/publish', { method: 'POST' }); });
      });
    },
    // Service pages are ordinary Blogger pages. Their ids are remembered so each is updated, never duplicated.
    pages: function (d) {
      var P = 'https://www.googleapis.com/blogger/v3/blogs/' + CFG.blogId + '/pages', links = clone(S.links);
      return api(P + '?status=LIVE&status=DRAFT&view=ADMIN&fetchBodies=true').then(function (j) {
        var found = {};
        // A page belongs to the dashboard only if it STARTS with its marker section. The dashboard's own page
        // mentions the markers inside its code, so searching anywhere else would wrongly match it.
        // The first page found for each marker is kept, so a page is never copied again.
        (j.items || []).slice().reverse().forEach(function (p) { var m = /^\s*<section class="svc-hero" data-sd="(\w+)"/.exec(p.content || ''); if (m && !found[m[1]]) found[m[1]] = p; });
        // The Hire me page is kept the same way as the service pages.
        function specs() {
          var a = d.svc.items.map(function (x) { return { id: x.id, title: x.title, on: d.svc.show !== false && x.show !== false, html: function () { return R.page(d, x, links); } }; });
          if (d.hire) a.push({ id: 'hire', title: d.hire.title || 'Hire Me', on: d.hire.show !== false, html: function () { return R.hire(d, links); } });
          return a;
        }
        function pass() { return specs().reduce(function (chain, x) {
          return chain.then(function () {
            var on = x.on, p = found[x.id], post = { title: x.title, content: x.html() };
            if (!on) return p && p.status !== 'DRAFT' ? api(P + '/' + p.id + '/revert', { method: 'POST' }) : null;
            if (!p) return api(P + '?isDraft=false', body(post)).then(function (n) { found[x.id] = n; links[x.id] = { id: n.id, url: n.url }; });
            return api(P + '/' + p.id, Object.assign(body(post), { method: 'PATCH' })).then(function () { if (p.status === 'DRAFT') return api(P + '/' + p.id + '/publish', { method: 'POST' }); }).then(function () { links[x.id] = { id: p.id, url: p.url }; });
          });
        }, Promise.resolve()); }
        var urls = function () { return specs().map(function (x) { return (links[x.id] || {}).url; }).join(); }, was = urls();
        // New pages get their final address from Blogger, so links between them are written once more.
        return pass().then(function () { if (urls() !== was) return pass(); });
      }).then(function () { return links; });
    },
    upload: function (blob, name) {
      var D = 'https://www.googleapis.com/drive/v3/files';
      var folder = ids.folder ? Promise.resolve(ids.folder) : api(D + '?q=' + encodeURIComponent("name='Portfolio Website Images' and mimeType='application/vnd.google-apps.folder' and trashed=false") + '&fields=files(id)').then(function (j) {
        if (j.files[0]) return j.files[0].id;
        return api(D + '?fields=id', body({ name: 'Portfolio Website Images', mimeType: 'application/vnd.google-apps.folder' })).then(function (f) { return f.id; });
      });
      return folder.then(function (f) {
        ids.folder = f;
        var fd = new FormData();
        fd.append('metadata', new Blob([JSON.stringify({ name: name, parents: [f] })], { type: 'application/json' }));
        fd.append('file', blob);
        return api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', body: fd });
      }).then(function (f) {
        return api(D + '/' + f.id + '/permissions', body({ role: 'reader', type: 'anyone' })).then(function () { return 'https://lh3.googleusercontent.com/d/' + f.id; });
      });
    }
  };
  var Store = LIVE ? Live : Practice;
  function pack() { return { v: 1, rev: S.rev, draft: S.draft, published: S.published, publishedAt: S.publishedAt, history: S.history, media: S.media, links: S.links }; }
  var localKey = 'sdx-unsaved';

  /* ---------- Menu and forms ---------- */
  function svg(p) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + p + '</svg>'; }
  var MENU = [
    ['home', 'Overview', '<path d="M3 11l9-8 9 8v9H3z"/><path d="M9 20v-6h6v6"/>'],
    ['work', 'Projects', '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V4h8v3"/>'],
    ['strip', 'Campaign images', '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 16l5-5 4 4 3-3 6 5"/>'],
    ['experience', 'Experience', '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 4-7 8-7s8 2 8 7"/>'],
    ['certs', 'Certifications', '<circle cx="12" cy="9" r="6"/><path d="M9 14l-1 7 4-2 4 2-1-7"/>'],
    ['-'],
    ['hero', 'Home banner', '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h7M7 13h5"/>'],
    ['svc', 'Service pages', '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4z"/><path d="M14 17h6M17 14v6"/>'],
    ['hire', 'Hire me page', '<path d="M12 3v18M16 7H10a3 3 0 0 0 0 6h4a3 3 0 0 1 0 6H8"/>'],
    ['about', 'About and numbers', '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'],
    ['services', 'Services', '<path d="M12 3l3 6 6 1-4 5 1 6-6-3-6 3 1-6-4-5 6-1z"/>'],
    ['process', 'How I work', '<path d="M5 6h14M5 12h14M5 18h14"/><path d="M3 6h.01M3 12h.01M3 18h.01"/>'],
    ['contact', 'Contact', '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>'],
    ['-'],
    ['media', 'Image library', '<rect x="3" y="3" width="8" height="8"/><rect x="13" y="3" width="8" height="8"/><rect x="3" y="13" width="8" height="8"/><rect x="13" y="13" width="8" height="8"/>'],
    ['history', 'History and backup', '<path d="M4 12a8 8 0 1 0 3-6L4 8"/><path d="M4 3v5h5M12 8v4l3 2"/>']
  ];
  var heads = [{ k: 'eyebrow', l: 'Small heading', max: 40 }, { k: 'title', l: 'Main heading', max: 70 }];
  var showT = { k: 'show', t: 'toggle', l: 'Show this section on the website', def: true };
  var catOpts = [['marketing', 'Marketing'], ['website', 'Website'], ['ecommerce', 'E-commerce']];
  var iconOpts = [['search', 'Search'], ['social', 'Social media'], ['chart', 'Charts'], ['pin', 'Location'], ['mail', 'Email'], ['pen', 'Writing'], ['globe', 'Website'], ['cart', 'Shopping']];
  var FORMS = {
    hero: { title: 'Home banner', lead: 'The first thing visitors see. Update it when your role or main message changes.', path: 'hero', fields: [
      { k: 'eyebrow', l: 'Greeting', max: 40 }, { k: 'name', l: 'Your name', max: 40, req: 1 }, { k: 'role', l: 'Your role', max: 40, req: 1 },
      { k: 'intro', t: 'area', l: 'Introduction', max: 180, h: 'One or two sentences.' }, { row: [{ k: 'button1', l: 'First button', max: 24 }, { k: 'button2', l: 'Second button', max: 24 }] },
      { k: 'photo', t: 'image', l: 'Your photo', h: 'A portrait photo, taller than it is wide, works best. A plain or removed background looks best here.' }] },
    svc: { title: 'Service pages', lead: 'The three doors near the top of your home page. Each one opens its own page, which shows matching projects automatically.', path: 'svc', fields: [showT].concat(heads), list: { k: 'items', one: 'service page', fixed: 1, name: function (x) { return x.word + ': ' + x.title; }, sub: function (x) { return x.short; }, blank: {}, fields: [
      { row: [{ k: 'word', l: 'One word', max: 12, req: 1 }, { k: 'title', l: 'Service name', max: 40, req: 1, h: 'Also the page title on Google.' }] }, { k: 'short', t: 'area', l: 'Short text on the door', max: 110 }, { k: 'icon', t: 'select', l: 'Icon', opts: iconOpts },
      { k: 'headline', l: 'Page headline', max: 70, req: 1 }, { k: 'intro', t: 'area', l: 'Page introduction', max: 220 },
      { k: 'points', t: 'table', l: 'What you do', cols: [['label', 'Task'], ['text', 'Short explanation']], add: '+ Add a task' }, { k: 'steps', t: 'table', l: 'How you work', cols: [['label', 'Step'], ['text', 'Short explanation']], add: '+ Add a step' }, { k: 'tools', t: 'area', l: 'Tools', max: 160, h: 'Separate with commas. List only tools you really use.' }] } },
    hire: { title: 'Hire me page', lead: 'Your packages and prices. Change a price here and press Publish; the Hire me page and its links update together.', path: 'hire', fields: [{ k: 'show', t: 'toggle', l: 'Show the Hire me page on the website', def: true },
      { k: 'title', l: 'Page name', max: 30, req: 1, h: 'Also the page title on Google. Keep it the same after the page is live, so its address does not break.' }, { k: 'headline', l: 'Page headline', max: 80, req: 1 }, { k: 'intro', t: 'area', l: 'Introduction', max: 220 },
      { k: 'gst', l: 'Tax note after each price', max: 20, ph: '+ GST', h: 'Shown next to every price. Leave empty if prices include GST.' }, { k: 'whatsapp', t: 'tel', l: 'WhatsApp number', h: 'Adds Chat on WhatsApp buttons. Leave empty to use email only.' }, { k: 'points', t: 'table', l: 'Why hire me (small boxes under the headline)', cols: [['label', 'Title'], ['text', 'Short explanation']], add: '+ Add a box' },
      { k: 'offer', t: 'area', l: 'Offer banner', max: 200, h: 'Leave empty to hide it. Write prices as Rs 1,999; the website shows the rupee sign.' },
      { k: 'webText', t: 'area', l: 'Text above website packages', max: 160 }, { k: 'storeText', t: 'area', l: 'Text above online store packages', max: 160 }, { k: 'monthlyText', t: 'area', l: 'Text above monthly plans', max: 160 },
      { k: 'addons', t: 'table', l: 'Small jobs and add-ons', cols: [['label', 'Service'], ['text', 'Price']], add: '+ Add a small job' }, { k: 'costs', t: 'area', l: 'Costs the client pays directly', max: 320 },
      { k: 'faq', t: 'table', l: 'Questions and answers', cols: [['label', 'Question'], ['text', 'Answer']], add: '+ Add a question' }],
      list: { k: 'plans', one: 'package', name: function (x) { return x.name; }, sub: function (x) { return '₹' + x.price + ' ' + (x.unit || '') + ' · ' + ({ web: 'Website', store: 'Online store', monthly: 'Monthly' }[x.group] || ''); }, tag: function (x) { return x.badge ? [x.badge, ''] : null; }, blank: { group: 'web', name: '', price: '', unit: 'one-time', time: '', badge: '', text: '' }, fields: [
      { k: 'name', l: 'Package name', max: 40, req: 1 }, { row: [{ k: 'price', l: 'Price in rupees', max: 10, ph: '9,999' }, { k: 'unit', l: 'Paid', max: 16, ph: 'one-time' }] },
      { k: 'group', t: 'select', l: 'Where it appears', opts: [['web', 'Websites'], ['store', 'Online stores'], ['monthly', 'Monthly plans']] }, { k: 'time', l: 'Delivery time', max: 40, ph: 'Ready in 7-10 working days' },
      { k: 'badge', l: 'Highlight label (optional)', max: 24, ph: 'Most popular', h: 'Gives the card a green border. Use on one or two packages only.' }, { k: 'text', t: 'area', l: 'What is included', max: 420, h: 'One point per line.' }] } },
    services: { title: 'Services', lead: 'List only what you can really do.', path: 'services', fields: [showT].concat(heads), list: { k: 'items', one: 'service', name: function (x) { return x.title; }, sub: function (x) { return x.text; }, blank: { icon: 'chart', title: '', text: '' }, fields: [
      { k: 'title', l: 'Service name', max: 40, req: 1 }, { k: 'text', t: 'area', l: 'Description', max: 140 }, { k: 'icon', t: 'select', l: 'Icon', opts: iconOpts }] } },
    strip: { title: 'Campaign images', lead: 'The row of images across the page. Replace the demo graphics with real screenshots, with private data hidden.', path: 'strip', fields: [showT], list: { k: 'items', one: 'image', name: function (x) { return x.image ? (x.image.alt || 'Screenshot') : (x.note || 'Demo graphic'); }, sub: function (x) { return x.image ? 'Your image' : 'Demo graphic'; }, blank: { demo: 'd1', note: 'Demo graphic', image: null }, fields: [
      { k: 'image', t: 'image', l: 'Screenshot', h: 'Wide images work best. They are cropped to the same height on the website.', hide: 1 }] } },
    about: { title: 'About and numbers', lead: 'Your story and the four number boxes. Automatic numbers update themselves.', path: 'about', fields: [showT].concat(heads, [{ k: 'text', t: 'area', l: 'About you', max: 420, h: 'Leave an empty line to start a new paragraph.' }, { k: 'button', l: 'Button text', max: 24 }]), list: { k: 'facts', one: 'number box', name: function (x) { return R.factNumber(S.draft, x) + ' ' + x.title; }, sub: function (x) { return x.count && x.count !== 'manual' ? 'Counts automatically' : 'You type this number'; }, blank: { count: 'manual', number: '', title: '', text: '' }, fields: [
      { k: 'title', l: 'Title', max: 30, req: 1 }, { k: 'count', t: 'select', l: 'Where the number comes from', opts: [['manual', 'I will type it'], ['google', 'Count my Google certificates'], ['certs', 'Count all my certificates'], ['jobs', 'Count my jobs'], ['cases', 'Count my real projects']], re: 1 },
      { k: 'number', l: 'Number', max: 6, when: function (x) { return !x.count || x.count === 'manual'; } }, { k: 'text', t: 'area', l: 'Short text', max: 90 }] } },
    experience: { title: 'Experience', lead: 'Keep your newest job first. Review your current job every 3 months.', path: 'experience', fields: [showT].concat(heads), list: { k: 'items', one: 'job', top: 1, name: function (x) { return x.role; }, sub: function (x) { return x.org; }, tag: function (x) { return x.current ? ['Current', ''] : null; }, blank: { role: '', org: '', start: '', end: '', current: false, text: '' }, fields: [
      { k: 'role', l: 'Job title', max: 60, req: 1 }, { k: 'org', l: 'Company and place', max: 90, req: 1 }, { row: [{ k: 'start', l: 'Started', max: 12, ph: 'Sep 2026' }, { k: 'end', l: 'Ended', max: 12, ph: 'Jun 2026', when: function (x) { return !x.current; } }] },
      { k: 'current', t: 'toggle', l: 'I work here now', re: 1 }, { k: 'text', t: 'area', l: 'What you did and achieved', max: 320, h: 'Say what you really did. Include a result only if you can prove it.' }] } },
    process: { title: 'How I work', lead: 'Your steps. This rarely needs changing.', path: 'process', fields: [showT].concat(heads), list: { k: 'items', one: 'step', name: function (x) { return x.title; }, sub: function (x) { return x.text; }, blank: { title: '', text: '' }, fields: [{ k: 'title', l: 'Step name', max: 40, req: 1 }, { k: 'text', t: 'area', l: 'Description', max: 120 }] } },
    work: { title: 'Projects', lead: 'Your projects. Add one after each finished campaign or website, using real facts only.', path: 'work', fields: [showT].concat(heads), list: { k: 'items', one: 'project', top: 1, thumb: 1, name: function (x) { return x.title; }, sub: function (x) { return [x.platform, x.dates].filter(Boolean).join(' · ') || x.text; }, tag: function (x) { return { demo: ['Demo', 'd'], learning: ['Learning', 'd'], real: ['Real', ''] }[x.kind]; }, blank: { kind: 'real', cat: 'marketing', role: '', tools: '', credits: '', link: '', before: null, after: null, art: 'line', tag: '', title: '', text: '', image: null, platform: '', dates: '', client: '', problem: '', did: '', results: [], lessons: '' }, fields: [
      { k: 'title', l: 'Title', max: 70, req: 1, ph: 'What changed, for whom' }, { row: [{ k: 'kind', t: 'select', l: 'Type', opts: [['real', 'Real project'], ['learning', 'Learning project'], ['demo', 'Demo placeholder']], re: 1 }, { k: 'cat', t: 'select', l: 'Category', opts: catOpts, re: 1 }] },
      { k: 'text', t: 'area', l: 'Short summary', max: 170, h: 'Shown on the card.' }, { k: 'image', t: 'image', l: 'Main image', h: 'A chart or campaign screenshot with private data hidden.', hide: 1 },
      { k: 'role', l: 'Your role', max: 50, ph: 'Website development', when: notDemo }, { k: 'link', t: 'url', l: 'Website link', ph: 'https://', when: notDemo, h: 'Adds a Visit website button.' }, { k: 'tools', l: 'Tools', max: 140, ph: 'WordPress, WooCommerce', when: notDemo, h: 'Separate with commas.' },
      { row: [{ k: 'platform', l: 'Platform', max: 40, ph: 'Google Ads' }, { k: 'dates', l: 'Dates', max: 40, ph: 'Dec 2026 – Feb 2027' }], when: notDemo },
      { k: 'client', t: 'area', l: 'The business', max: 300, when: notDemo }, { k: 'problem', t: 'area', l: 'The problem', max: 400, when: notDemo }, { k: 'did', t: 'area', l: 'What you did', max: 600, when: notDemo, h: 'Say clearly which parts were yours.' },
      { k: 'results', t: 'table', l: 'Results', when: notDemo, h: 'Example: Cost per order, ₹420, ₹290. Use numbers you can prove.' }, { k: 'lessons', t: 'area', l: 'What you learned', max: 400, when: notDemo },
      { k: 'before', t: 'image', l: 'Before picture', hide: 1, when: notDemo, h: 'For example the old website. Hide private data.' }, { k: 'after', t: 'image', l: 'After picture', hide: 1, when: notDemo },
      { k: 'credits', t: 'area', l: 'Who helped', max: 160, when: notDemo, h: 'Say who else worked on it, and if you used AI tools.' }, { k: 'tag', l: 'Label on the card (optional)', max: 24, ph: 'Case study', when: notDemo }] } },
    certs: { title: 'Certifications', lead: 'Add the expiry date and the dashboard will remind you 60 days before. Expiry dates are not shown on the website.', path: 'certs', fields: [showT].concat(heads), list: { k: 'items', one: 'certificate', top: 1, name: function (x) { return x.name; }, sub: function (x) { return [x.issuer, x.year].filter(Boolean).join(', '); }, tag: function (x) { var d = days(x.expires); return x.never ? null : !x.expires ? ['Add expiry', 'd'] : d < 0 ? ['Expired', 'd'] : d <= 60 ? [d + ' days left', 'd'] : null; }, blank: { name: '', issuer: 'Google Skillshop', year: String(new Date().getFullYear()), expires: '', link: '' }, fields: [
      { k: 'name', l: 'Certificate name', max: 70, req: 1 }, { row: [{ k: 'issuer', l: 'Given by', max: 40 }, { k: 'year', l: 'Year', max: 4 }] }, { k: 'never', t: 'toggle', l: 'This certificate does not expire', re: 1 },
      { k: 'expires', t: 'date', l: 'Expires on', when: function (x) { return !x.never; } }, { k: 'link', t: 'url', l: 'Link to prove it (optional)', ph: 'https://' }] } },
    contact: { title: 'Contact', lead: 'Check these every few months. A wrong email means lost work.', path: 'contact', fields: heads.concat([{ k: 'text', t: 'area', l: 'Message', max: 140 }, { k: 'button', l: 'Button text', max: 24 }, { k: 'email', t: 'email', l: 'Email', req: 1 }, { k: 'phone', t: 'tel', l: 'Phone' }, { k: 'showPhone', t: 'toggle', l: 'Show my phone number on the website', def: true }, { k: 'ask', t: 'toggle', l: 'Show “I need help with” buttons', def: true }, { k: 'linkedin', t: 'url', l: 'LinkedIn link' }]) }
  };
  function notDemo(x) { return x.kind !== 'demo'; }
  function days(d) { return d ? Math.ceil((new Date(d + 'T00:00:00') - new Date()) / 864e5) : NaN; }
  function get(p) { return p.split('.').reduce(function (o, k) { return o == null ? o : o[k]; }, S.draft); }
  function set(p, v) { var a = p.split('.'), k = a.pop(); var o = a.reduce(function (x, y) { return x[y]; }, S.draft); o[k] = v; }

  var uid = 0;
  function field(f, path, item) {
    if (f.when && !f.when(item)) return '';
    if (f.row) { var inner = f.row.map(function (x) { return field(x, path, item); }).join(''); return inner ? '<div class="xrow">' + inner + '</div>' : ''; }
    var p = path + '.' + f.k, v = item[f.k], id = 'x' + (++uid);
    if (f.t === 'toggle') return '<div class="xf"><label class="xck"><input type="checkbox" data-p="' + p + '"' + (f.re ? ' data-re="1"' : '') + ((v === undefined ? f.def : v) ? ' checked' : '') + '>' + esc(f.l) + '</label></div>';
    if (f.t === 'image') return imageField(f, p, v);
    if (f.t === 'table') return tableField(f, p, v || []);
    var lab = '<label for="' + id + '">' + esc(f.l) + (f.req ? ' <span aria-hidden="true">*</span>' : '') + '</label>';
    var attr = ' id="' + id + '" data-p="' + p + '"' + (f.req ? ' data-req="1"' : '') + (f.max ? ' data-max="' + f.max + '"' : '') + (f.ph ? ' placeholder="' + esc(f.ph) + '"' : '') + (f.h || f.max ? ' aria-describedby="' + id + 'h"' : '');
    var el = f.t === 'area' ? '<textarea' + attr + '>' + esc(v) + '</textarea>'
      : f.t === 'select' ? '<select' + attr + (f.re ? ' data-re="1"' : '') + '>' + f.opts.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === v ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>'
      : '<input type="' + (f.t || 'text') + '"' + attr + ' value="' + esc(v) + '">';
    var n = String(v || '').length;
    return '<div class="xf">' + lab + el + (f.h || f.max ? '<div class="xhelp" id="' + id + 'h"><span>' + esc(f.h || '') + '</span>' + (f.max ? '<span class="cnt' + (n > f.max ? ' over' : '') + '">' + n + ' / ' + f.max + '</span>' : '') + '</div>' : '') + '</div>';
  }
  function thumb(src) { return R.sized(src, 480) || src; }
  function imageField(f, p, v) {
    var has = v && v.src, id = 'x' + (++uid);
    return '<div class="xf"><span class="xlab">' + esc(f.l) + '</span><div class="ximg"><div class="ph">' + (has ? '<img src="' + R.safeUrl(thumb(v.src)) + '" alt="">' : 'No image yet') + '</div><div><div class="xbtns">' +
      '<button type="button" class="xb" data-a="pick" data-p2="' + p + '"' + (f.hide ? ' data-hide="1"' : '') + '>' + (has ? 'Replace image' : 'Upload image') + '</button>' +
      (S.media.length ? '<button type="button" class="xb q" data-a="lib" data-p2="' + p + '">Choose from library</button>' : '') +
      (has && p !== 'hero.photo' ? '<button type="button" class="xb q" data-a="noimg" data-p2="' + p + '">Remove</button>' : '') + '</div>' +
      (f.h ? '<div class="xhelp"><span>' + esc(f.h) + '</span></div>' : '') +
      (has ? '<div style="margin-top:12px"><label for="' + id + '">Describe the image</label><input type="text" id="' + id + '" data-p="' + p + '.alt" data-req="1" value="' + esc(v.alt) + '"><div class="xhelp"><span>For people who cannot see it, and for Google.' + (v.bytes ? ' File size ' + kb(v.bytes) + '.' : '') + '</span></div></div>' : '') + '</div></div></div>';
  }
  function tableField(f, p, rows) {
    var cols = f.cols || [['label', 'Measure'], ['before', 'Before'], ['after', 'After']];
    return '<div class="xf"><span class="xlab">' + esc(f.l) + '</span>' + rows.map(function (r, i) {
      return '<div style="display:flex;gap:8px;margin-bottom:8px;align-items:center"><div class="xrow" style="flex:1;gap:8px;grid-template-columns:' + (cols.length === 2 ? '1fr 2fr' : '1.4fr 1fr 1fr') + '">' + cols.map(function (c) {
        return '<input type="text" aria-label="' + c[1] + ', row ' + (i + 1) + '" placeholder="' + c[1] + '" data-p="' + p + '.' + i + '.' + c[0] + '" value="' + esc(r[c[0]]) + '">';
      }).join('') + '</div><button type="button" class="xi" data-a="rowdel" data-p2="' + p + '" data-i="' + i + '" aria-label="Remove row ' + (i + 1) + '">×</button></div>';
    }).join('') + '<button type="button" class="xb q" data-a="rowadd" data-p2="' + p + '">' + (f.add || '+ Add a result') + '</button>' + (f.h ? '<div class="xhelp"><span>' + esc(f.h) + '</span></div>' : '') + '</div>';
  }
  function listUI(form) {
    var L = form.list, path = form.path + '.' + L.k, items = get(path);
    return '<div class="xhead" style="margin:26px 0 12px"><h2>' + (S.page === 'work' ? 'Your projects' : S.page === 'about' ? 'Number boxes' : 'Your ' + L.one + 's') + '</h2>' + (L.fixed ? '' : '<button type="button" class="xb s" data-a="add">+ Add ' + L.one + '</button>') + '</div>' +
      (items.length ? '' : '<div class="xempty">Nothing here yet. Press “Add ' + L.one + '” to start.</div>') +
      items.map(function (x, i) {
        var k = path + '.' + i, open = S.open[k], off = x.show === false, tag = off ? ['Hidden', 'd'] : L.tag && L.tag(x);
        return '<section class="xitem' + (off ? ' off' : '') + '"><div class="xih"><button type="button" class="tt" data-a="open" data-k="' + k + '" aria-expanded="' + !!open + '">' +
          (L.thumb && x.image && x.image.src ? '<img class="th" src="' + R.safeUrl(thumb(x.image.src)) + '" alt="">' : '') + '<span class="tx"><b>' + esc(L.name(x) || 'New ' + L.one) + '</b><span>' + esc(L.sub(x) || '') + '</span></span>' + (tag ? '<span class="tag ' + tag[1] + '">' + esc(tag[0]) + '</span>' : '') + '</button>' +
          '<button type="button" class="xi" data-a="up" data-i="' + i + '" aria-label="Move up"' + (i ? '' : ' disabled') + '>↑</button><button type="button" class="xi" data-a="down" data-i="' + i + '" aria-label="Move down"' + (i < items.length - 1 ? '' : ' disabled') + '>↓</button></div>' +
          (open ? '<div class="xbody" style="padding-top:16px">' + L.fields.map(function (f) { return field(f, k, x); }).join('') +
            '<div class="xacts"><button type="button" class="xb" data-a="hide" data-i="' + i + '">' + (off ? 'Show on website' : 'Hide from website') + '</button>' + (L.fixed ? '' : '<button type="button" class="xb q" data-a="copy" data-i="' + i + '">Duplicate</button><span class="xsp"></span><button type="button" class="xb r" data-a="del" data-i="' + i + '">Delete</button>') + '</div></div>' : '') + '</section>';
      }).join('');
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function kb(b) { return b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.round(b / 1024) + ' KB'; }
  function ago(iso) { if (!iso) return 'never'; var d = Math.floor((Date.now() - new Date(iso)) / 864e5); return d < 1 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago'; }
  function when(iso) { return new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }); }
  function dirty() { return JSON.stringify(S.draft) !== JSON.stringify(S.published); }

  /* ---------- Reminders ---------- */
  function todos() {
    var d = S.draft, out = [], vis = function (a) { return a.filter(function (x) { return x.show !== false; }); };
    var demo = vis(d.work.items).filter(function (x) { return x.kind === 'demo'; }).length;
    if (d.work.show !== false && demo) out.push(['work', demo + ' demo project' + (demo > 1 ? 's are' : ' is') + ' still showing', 'Replace with a real campaign, or hide until you have one.']);
    var ds = d.strip.show !== false ? vis(d.strip.items).filter(function (x) { return !(x.image && x.image.src); }).length : 0;
    if (ds) out.push(['strip', ds + ' demo image' + (ds > 1 ? 's are' : ' is') + ' still showing', 'Upload real screenshots with private data hidden, or hide them.']);
    var hid = d.work.items.filter(function (x) { return x.kind === 'real' && x.show === false; }).length;
    if (hid) out.push(['work', hid + ' project' + (hid > 1 ? 's are' : ' is') + ' waiting, hidden', 'Add the missing details and pictures, then press Show on website.']);
    vis(d.experience.items).forEach(function (x) { if (x.current && String(x.text).length < 90) out.push(['experience', 'Say more about your current job', 'Only one short line about ' + x.org.split(/[,(]/)[0].trim() + '.']); });
    vis(d.certs.items).forEach(function (x) { var n = days(x.expires); if (!x.never && n <= 60) out.push(['certs', n < 0 ? 'Expired: ' + x.name : x.name + ' expires in ' + n + ' days', 'Renew it, then update the year and expiry date.']); });
    var noexp = vis(d.certs.items).filter(function (x) { return !x.never && !x.expires; }).length;
    if (noexp) out.push(['certs', 'Add expiry dates to ' + noexp + ' certificate' + (noexp > 1 ? 's' : ''), 'So you get a reminder in time.']);
    if (S.publishedAt && Date.now() - new Date(S.publishedAt) > 90 * 864e5) out.push(['experience', 'Not updated for over 3 months', 'Check your job, case studies and contact details.']);
    images(d).forEach(function (o) { if (o.img.bytes > 200 * 1024) out.push([o.page, 'A large image slows the page', (o.img.alt || 'Image') + ' is ' + kb(o.img.bytes) + '. Replace it.']); });
    return out;
  }
  function images(d) {
    var a = []; if (d.hero.photo && d.hero.photo.src) a.push({ page: 'hero', img: d.hero.photo, first: 1 });
    d.strip.items.forEach(function (x) { if (x.show !== false && x.image && x.image.src) a.push({ page: 'strip', img: x.image }); });
    d.work.items.forEach(function (x) { if (x.show !== false) [x.image, x.before, x.after].forEach(function (m) { if (m && m.src) a.push({ page: 'work', img: m }); }); });
    return a;
  }
  function problems() {
    var bad = [], d = S.draft;
    function need(v, page, msg) { if (!String(v || '').trim()) bad.push([page, msg]); }
    need(d.hero.name, 'hero', 'Your name is empty.'); need(d.hero.role, 'hero', 'Your role is empty.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.contact.email || '')) bad.push(['contact', 'The email address is not complete.']);
    if (d.contact.linkedin && !/^https:\/\//.test(d.contact.linkedin)) bad.push(['contact', 'The LinkedIn link must start with https://']);
    [['services', 'items', 'title'], ['experience', 'items', 'role'], ['work', 'items', 'title'], ['certs', 'items', 'name'], ['process', 'items', 'title'], ['about', 'facts', 'title'], ['svc', 'items', 'title']].forEach(function (c) {
      d[c[0]][c[1]].forEach(function (x) { if (x.show !== false) need(x[c[2]], c[0], 'An item in ' + FORMS[c[0]].title + ' has no title.'); });
    });
    d.work.items.forEach(function (x) { if (x.show !== false && x.link && !/^https:\/\//.test(x.link)) bad.push(['work', 'The website link for ' + x.title + ' must start with https://']); });
    d.certs.items.forEach(function (x) { if (x.link && !/^https?:\/\//.test(x.link)) bad.push(['certs', 'The link for ' + x.name + ' must start with https://']); });
    images(d).forEach(function (o) { need(o.img.alt, o.page, 'An image in ' + FORMS[o.page].title + ' has no description.'); });
    return bad;
  }
  function weight() {
    var html = new TextEncoder().encode(R.render(S.draft, S.links)).length + CFG.shellBytes;
    var im = images(S.draft), first = im.filter(function (o) { return o.first; }).reduce(function (n, o) { return n + (o.img.bytes || 0); }, 0);
    var later = im.filter(function (o) { return !o.first; }).reduce(function (n, o) { return n + (o.img.bytes || 0); }, 0);
    return { html: html, first: first, later: later, total: html + first };
  }

  /* ---------- Screens ---------- */
  function overview() {
    var t = todos(), w = weight(), d = S.draft, pct = Math.min(100, Math.round(w.total / (400 * 1024) * 100));
    var real = d.work.items.filter(function (x) { return x.kind === 'real' && x.show !== false; }).length;
    return '<div class="xhead"><h1>Hello, ' + esc(d.hero.name.split(' ')[0]) + '</h1></div><p class="xlead">' + (t.length ? 'Here is what needs your attention.' : 'Everything is up to date.') + '</p>' +
      (LIVE ? '' : '<div class="xnote">Practice mode. Changes stay in this browser and do not reach your website yet.</div>') +
      '<div class="xcard"><h2>Keep it up to date</h2><ul class="xtodo">' + (t.length ? t.map(function (x) { return '<li><i aria-hidden="true">!</i><div><b>' + esc(x[1]) + '</b>' + esc(x[2]) + '</div><button type="button" class="xb" data-a="go" data-g="' + x[0] + '">Update</button></li>'; }).join('') : '<li class="ok"><i aria-hidden="true">✓</i><div><b>Nothing to do</b>Come back after your next campaign.</div></li>') + '</ul></div>' +
      '<div class="xcard"><h2>Quick add</h2><div class="xbtns"><button type="button" class="xb s" data-a="quick" data-g="work">+ Project</button><button type="button" class="xb" data-a="quick" data-g="certs">+ Certificate</button><button type="button" class="xb" data-a="quick" data-g="strip">+ Screenshot</button><button type="button" class="xb" data-a="quick" data-g="experience">+ Job</button></div></div>' +
      '<div class="xgrid"><div class="xcard"><h3>Real projects</h3><div class="xnum">' + real + '</div></div><div class="xcard"><h3>Certificates</h3><div class="xnum">' + d.certs.items.filter(function (x) { return x.show !== false; }).length + '</div></div><div class="xcard"><h3>Last published</h3><div class="xnum" style="font-size:22px">' + cap(ago(S.publishedAt)) + '</div></div></div>' +
      '<div class="xcard"><h2>Website speed</h2><p>First screen: about <b>' + kb(w.total) + '</b> (page ' + kb(w.html) + ' before compression, your photo up to ' + kb(w.first) + ').' + (w.later ? ' Other images, loaded only when a visitor scrolls: ' + kb(w.later) + '.' : '') + '</p><div class="xbar" role="img" aria-label="' + pct + '% of the 400 KB limit"><i style="width:' + pct + '%"></i></div><p>' + (w.total < 400 * 1024 ? 'Light. Keep it under 400 KB.' : 'Getting heavy. Use a smaller photo or shorter text.') + '</p></div>';
  }
  function mediaPage() {
    return '<div class="xhead"><h1>Image library</h1><button type="button" class="xb s" data-a="upmedia">Upload image</button></div><p class="xlead">Images are made smaller automatically before they are saved. Anyone with the link can open an uploaded image, so hide private data first.</p>' +
      (S.media.length ? '<div class="xmedia">' + S.media.map(function (m, i) { return '<figure><img loading="lazy" src="' + R.safeUrl(thumb(m.src)) + '" alt=""><figcaption><b>' + esc(m.alt || m.name) + '</b>' + kb(m.bytes) + ', ' + m.w + ' × ' + m.h + '<br><button type="button" class="xb q" style="padding:4px 0;min-height:32px" data-a="mdel" data-i="' + i + '">Remove</button></figcaption></figure>'; }).join('') + '</div>' : '<div class="xempty">No images yet.</div>');
  }
  function historyPage() {
    return '<div class="xhead"><h1>History and backup</h1></div><p class="xlead">Each time you publish, the previous version is kept here. The last 8 versions are saved.</p><div class="xcard"><h2>Earlier versions</h2>' +
      (S.history.length ? '<ul class="xtodo">' + S.history.map(function (h, i) { return '<li class="ok"><i aria-hidden="true">↺</i><div><b>' + when(h.at) + '</b>Published version</div><button type="button" class="xb" data-a="restore" data-i="' + i + '">Restore</button></li>'; }).join('') + '</ul>' : '<p>Versions will appear after you publish twice.</p>') + '</div>' +
      '<div class="xcard"><h2>Backup file</h2><p style="margin-bottom:12px">Keep a copy of all your text and image links on your computer.</p><div class="xbtns"><button type="button" class="xb" data-a="export">Download backup</button><button type="button" class="xb" data-a="import">Restore from backup</button></div></div>' +
      '<div class="xcard"><h2>Start again</h2><p style="margin-bottom:12px">Throw away unpublished changes and go back to what is on the website.</p><button type="button" class="xb r" data-a="discard"' + (S.published && dirty() ? '' : ' disabled') + '>Discard changes</button></div>';
  }
  function page() {
    if (S.page === 'home') return overview();
    if (S.page === 'media') return mediaPage();
    if (S.page === 'history') return historyPage();
    var f = FORMS[S.page], item = get(f.path);
    var simple = f.list && f.path !== 'strip';
    return '<div class="xhead"><h1>' + f.title + '</h1></div><p class="xlead">' + f.lead + '</p>' +
      (f.list && !simple ? listUI(f) : '') +
      (f.list ? (simple ? listUI(f) : '') + '<div class="xcard" style="margin-top:22px"><h2>Section settings</h2>' : '<div class="xcard">') + f.fields.map(function (x) { return field(x, f.path, item); }).join('') + '</div>';
  }
  function side() {
    var t = todos(), n = {}; t.forEach(function (x) { n[x[0]] = (n[x[0]] || 0) + 1; });
    return MENU.map(function (m) { return m[0] === '-' ? '<hr>' : '<button type="button" data-a="go" data-g="' + m[0] + '" class="' + (S.page === m[0] ? 'on' : '') + '"' + (S.page === m[0] ? ' aria-current="page"' : '') + '>' + svg(m[2]) + m[1] + (n[m[0]] ? '<span class="dot" aria-label="' + n[m[0]] + ' reminders">' + n[m[0]] + '</span>' : '') + '</button>'; }).join('') + '<a class="site" href="https://' + CFG.host + '/" target="_blank" rel="noopener">' + svg('<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>') + 'Visit site</a>';
  }
  function bar() {
    var n = todos().length, it = [['go', 'home', 'Overview', MENU[0][2]], ['go', 'work', 'Work', MENU[1][2]], ['addmenu', '', 'Add', '<path d="M12 5v14M5 12h14"/>'], ['pv', '', 'Preview', '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'], ['nav', '', 'Menu', '<path d="M4 7h16M4 12h16M4 17h16"/>']];
    return it.map(function (x) {
      var on = x[0] === 'pv' ? S.preview : x[0] === 'go' && !S.preview && S.page === x[1];
      return '<button type="button" data-a="' + x[0] + '"' + (x[1] ? ' data-g="' + x[1] + '"' : '') + ' class="' + (on ? 'on' : '') + (x[0] === 'addmenu' ? ' add' : '') + '"' + (x[0] === 'nav' ? ' aria-expanded="false"' : on ? ' aria-current="true"' : '') + '><i>' + svg(x[3]) + '</i>' + x[2] + (x[1] === 'home' && n ? '<span class="dot" aria-label="' + n + ' reminders">' + n + '</span>' : '') + '</button>';
    }).join('');
  }
  function menu(o) {
    root.classList.toggle('xopen', o); var b = $('.xtab [data-a=nav]'); if (b) b.setAttribute('aria-expanded', o);
    if (o) { var f = $('.xside .on') || $('.xside button'); if (f) f.focus({ preventScroll: true }); }
  }
  function status() { return S.saving || (!S.published ? 'Not published yet' : dirty() ? '<b>Unpublished changes</b>' : 'Published ' + ago(S.publishedAt)); }
  function shell() {
    root.innerHTML = '<header class="xtop"><span class="xlogo">' + esc(CFG.siteName) + '<small>Dashboard</small></span><span class="xsp"></span><span class="xstat" role="status"></span><a class="xb q hm" href="https://' + CFG.host + '/" target="_blank" rel="noopener">Visit site</a><button type="button" class="xb q hm" data-a="pv">Preview</button><button type="button" class="xb" data-a="save">Save draft</button><button type="button" class="xb s" data-a="publish">Publish</button></header>' +
      '<nav class="xside" aria-label="Dashboard"></nav><div class="xmain"><main class="xpage" tabindex="-1"></main><section class="xprev" aria-label="Preview"><div class="xpt"><button type="button" data-a="dev" data-d="phone">Phone</button><button type="button" data-a="dev" data-d="tablet">Tablet</button><button type="button" data-a="dev" data-d="desktop">Computer</button><span class="xsp"></span><button type="button" data-a="pv" aria-label="Close preview">Close</button></div><div class="xstage"><iframe title="Website preview"></iframe></div></section></div>' +
      '<nav class="xtab" aria-label="Quick menu"></nav><dialog></dialog><div class="xtoast" role="status"></div><input type="file" class="vh" id="sdx-file" accept="image/png,image/jpeg,image/webp" tabindex="-1" aria-hidden="true"><input type="file" class="vh" id="sdx-json" accept="application/json,.json" tabindex="-1" aria-hidden="true">';
    frame();
  }
  function $(s) { return root.querySelector(s); }
  function draw(keep) {
    uid = 0; var pg = $('.xpage'), y = pg.scrollTop, my = $('.xmain').scrollTop;
    pg.innerHTML = page(); $('.xside').innerHTML = side(); $('.xtab').innerHTML = bar(); $('.xstat').innerHTML = status();
    root.classList.toggle('pv', S.preview);
    root.querySelectorAll('[data-a=dev]').forEach(function (b) { b.classList.toggle('on', b.dataset.d === S.device); b.setAttribute('aria-pressed', b.dataset.d === S.device); });
    if (keep) { pg.scrollTop = y; $('.xmain').scrollTop = my; } else { pg.scrollTop = 0; $('.xmain').scrollTop = 0; }
    preview(!keep);
  }

  /* ---------- Preview ---------- */
  var fr, frReady = false;
  function frame() {
    fr = $('.xstage iframe'); frReady = false;
    fr.onload = function () { frReady = true; fr.contentDocument.addEventListener('click', function (e) { if (e.target.closest('#menu-btn')) { fr.contentDocument.getElementById('main-nav').classList.toggle('open'); return; } var a = e.target.closest('a'); if (a) { e.preventDefault(); var h = a.getAttribute('href') || ''; if (a.dataset.svc) { S.pvPage = a.dataset.svc; return preview(true); } if (S.pvPage && /^\/(#|$)/.test(h)) { S.pvPage = null; return preview(true); } if (h[0] === '#') { var t = fr.contentDocument.querySelector(h); if (t) t.scrollIntoView(); } } }); preview(true); };
    fr.srcdoc = CFG.previewShell;
    new ResizeObserver(size).observe($('.xstage'));
  }
  function size() {
    var st = $('.xstage'); if (!st || !S.preview) return; var w = { phone: 390, tablet: 768, desktop: 1280 }[S.device], pad = 20, k = Math.min(1, (st.clientWidth - pad) / w);
    fr.style.width = w + 'px'; fr.style.height = (st.clientHeight / k) + 'px'; fr.style.transform = 'scale(' + k + ') translateX(-50%)';
  }
  function preview(jump) {
    if (!S.preview || !frReady) return; size();
    var doc = fr.contentDocument, m = doc.querySelector('main'), y = fr.contentWindow.scrollY;
    var pid = S.pvPage;
    if (S.page === 'svc') S.draft.svc.items.forEach(function (x, i) { if (S.open['svc.items.' + i]) pid = x.id; });
    if (S.page === 'hire') pid = 'hire';
    var pg = pid === 'hire' && S.draft.hire ? 'hire' : pid && S.draft.svc.items.filter(function (x) { return x.id === pid; })[0];
    m.innerHTML = pg === 'hire' ? R.hire(S.draft, S.links) : pg ? R.page(S.draft, pg, S.links) : R.render(S.draft, S.links);
    // On phones and tablets the dashboard has its own bottom bar; two stacked bars would confuse.
    doc.querySelector('.tabbar').style.display = matchMedia('(max-width:1023px),(max-width:1200px) and (pointer:coarse)').matches ? 'none' : '';
    var map = { hero: '.hero', services: '#services', strip: '.strip', svc: '#help', about: '#about', experience: '#experience', process: '#process', work: '#work', certs: '#certifications', contact: '#contact' };
    doc.documentElement.style.scrollBehavior = 'auto';
    if (pg) { fr.contentWindow.scrollTo(0, jump ? 0 : y); return; }
    if (jump && map[S.page]) { var t = doc.querySelector(map[S.page]); if (t) { t.scrollIntoView(); return; } }
    fr.contentWindow.scrollTo(0, y);
  }

  /* ---------- Saving ---------- */
  var tm, pt;
  function changed() {
    try { localStorage.setItem(localKey, JSON.stringify({ at: Date.now(), draft: S.draft })); } catch (e) { }
    clearTimeout(pt); pt = setTimeout(function () { preview(); $('.xstat').innerHTML = status(); $('.xside').innerHTML = side(); }, 250);
    if (!LIVE) { clearTimeout(tm); tm = setTimeout(function () { save(true); }, 900); }
  }
  var chain = Promise.resolve();
  function save(quiet) {
    chain = chain.catch(function () { }).then(function () {
      if (!quiet) { S.saving = 'Saving…'; $('.xstat').innerHTML = status(); }
      S.rev++;
      return Store.save(pack()).then(function () { S.saving = ''; try { localStorage.removeItem(localKey); } catch (e) { } if (!quiet) toast('Draft saved'); $('.xstat').innerHTML = status(); },
        function (e) { S.rev--; S.saving = ''; $('.xstat').innerHTML = status(); fail(e); throw e; });
    });
    return chain;
  }
  function publish() {
    var bad = problems(), t = todos(), w = weight();
    dialog('<h2>' + (bad.length ? 'Fix these first' : 'Publish to your website?') + '</h2>' +
      (bad.length ? '<ul class="xtodo">' + bad.map(function (b) { return '<li><i aria-hidden="true">!</i><div>' + esc(b[1]) + '</div><button type="button" class="xb" data-a="go" data-g="' + b[0] + '">Fix</button></li>'; }).join('') + '</ul>'
        : '<p style="margin-bottom:12px">The website will show your latest changes. Publishing does not change who can see your blog.</p>' + (t.length ? '<div class="xnote">Still to do: ' + esc(t.slice(0, 3).map(function (x) { return x[1]; }).join('; ')) + (t.length > 3 ? '; and ' + (t.length - 3) + ' more' : '') + '. You can publish now and do these later.</div>' : '') + '<p>First screen size: ' + kb(w.total) + '.</p>'),
      bad.length ? [['Close', 'x']] : [['Cancel', 'x'], ['Publish now', 'pubok', 's']]);
  }
  function doPublish() {
    closeDlg(); S.saving = 'Publishing…'; $('.xstat').innerHTML = status();
    var before = { p: S.published, at: S.publishedAt, h: S.history.slice() };
    chain = chain.catch(function () { }).then(function () { return Store.pages(S.draft); }).then(function (l) { S.links = l || S.links; return Store.publish(R.render(S.draft, S.links)); }).then(function () {
      if (before.p) S.history = [{ at: before.at, data: before.p }].concat(S.history).slice(0, 8);
      S.published = clone(S.draft); S.publishedAt = new Date().toISOString(); S.saving = ''; S.rev++;
      return Store.save(pack()).catch(function (e) { S.rev--; throw e; });
    }).then(function () { try { localStorage.removeItem(localKey); } catch (e) { } draw(true); toast(LIVE ? 'Published. Your website is updated.' : 'Published in practice mode.'); },
      function (e) { S.saving = ''; draw(true); fail(e); });
    return chain;
  }

  /* ---------- Images ---------- */
  var target = null, shot = null;
  function pick(path, hide) { target = { path: path, hide: hide }; var f = document.getElementById('sdx-file'); f.value = ''; f.click(); }
  function gotFile(file) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return toast('Please choose a PNG, JPG or WebP image.');
    if (file.size > 25 * 1048576) return toast('That image is over 25 MB. Please choose a smaller one.');
    var u = URL.createObjectURL(file), im = new Image();
    im.onerror = function () { URL.revokeObjectURL(u); toast('That image could not be opened.'); };
    im.onload = function () { URL.revokeObjectURL(u); shot = { im: im, name: file.name, boxes: [] }; editor(); };
    im.src = u;
  }
  function editor() {
    var keepAlpha = target.path === 'hero.photo';
    dialog('<h2>Prepare your image</h2>' + (keepAlpha ? '' : '<p style="margin-bottom:10px"><b>Hide private data:</b> drag over names, emails, order numbers or amounts you must not show. Each area is covered for good.</p>') +
      '<canvas class="xcv"></canvas><div class="xbtns" style="margin:10px 0 14px">' + (keepAlpha ? '' : '<button type="button" class="xb q" data-a="unbox">Undo last cover</button>') + '</div><div class="xf"><label for="sdx-alt">Describe the image *</label><input type="text" id="sdx-alt" value="' + (keepAlpha ? esc(S.draft.hero.name + ', ' + S.draft.hero.role) : '') + '" placeholder="Google Ads results for December"><div class="xhelp"><span>It will be made smaller and saved as WebP.</span></div></div>',
      [['Cancel', 'x'], ['Save image', 'imgok', 's']]);
    var cv = $('.xcv'), start = null; paint(cv);
    if (keepAlpha) return;
    function pos(e) { var r = cv.getBoundingClientRect(), k = Math.min(r.width / cv.width, r.height / cv.height), ox = (r.width - cv.width * k) / 2, oy = (r.height - cv.height * k) / 2; return { x: Math.max(0, Math.min(cv.width, (e.clientX - r.left - ox) / k)), y: Math.max(0, Math.min(cv.height, (e.clientY - r.top - oy) / k)) }; }
    cv.onpointerdown = function (e) { start = pos(e); cv.setPointerCapture(e.pointerId); };
    cv.onpointermove = function (e) { if (!start) return; var p = pos(e); paint(cv, box(start, p)); };
    cv.onpointerup = function (e) { if (!start) return; var b = box(start, pos(e)); start = null; if (b.w > 5 && b.h > 5) shot.boxes.push(b); paint(cv); };
    cv.onpointercancel = function () { start = null; paint(cv); };
  }
  function box(a, b) { return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }; }
  function paint(cv, extra) {
    var im = shot.im, k = Math.min(1, 1280 / Math.max(im.naturalWidth, im.naturalHeight)); cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k);
    var c = cv.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(im, 0, 0, cv.width, cv.height); c.fillStyle = '#173d1a';
    shot.boxes.concat(extra ? [extra] : []).forEach(function (b) { c.fillRect(b.x, b.y, b.w, b.h); });
  }
  function toBlob(cv, q) { return new Promise(function (ok) { cv.toBlob(ok, 'image/webp', q); }); }
  function shrink(cv) {
    var qs = [.86, .78, .7, .6, .5], i = 0;
    function next() { return toBlob(cv, qs[i]).then(function (b) { if (b && b.size <= 120 * 1024 || ++i >= qs.length) return b; return next(); }); }
    return next();
  }
  function saveImage(btn) {
    var alt = document.getElementById('sdx-alt'), cv = $('.xcv');
    if (!alt.value.trim()) { alt.classList.add('bad'); alt.focus(); return; }
    btn.disabled = true; btn.textContent = 'Saving…';
    var text = alt.value.trim(), name = text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) + '.webp', blob;
    shrink(cv).then(function (b) { if (!b) throw new Error('This browser could not prepare the image.'); blob = b; return Store.upload(b, name); }).then(function (src) {
      var m = { src: src, alt: text, w: cv.width, h: cv.height, bytes: blob.size, name: name };
      S.media.unshift(m); if (target.path) { set(target.path, clone(m)); delete get(target.path).name; }
      closeDlg(); draw(true); changed(); if (!LIVE || !target.path) save(true).catch(function () { }); toast('Image saved, ' + kb(blob.size));
    }).catch(function (e) { btn.disabled = false; btn.textContent = 'Save image'; fail(e); });
  }

  /* ---------- Small helpers ---------- */
  function dialog(html, btns) {
    var d = $('dialog'); d.innerHTML = '<div class="xdb">' + html + '</div><div class="xdf">' + btns.map(function (b) { return '<button type="button" class="xb ' + (b[2] || '') + '" data-a="' + b[1] + '"' + (b[3] != null ? ' data-i="' + b[3] + '"' : '') + '>' + b[0] + '</button>'; }).join('') + '</div>';
    if (!d.open) d.showModal();
  }
  function closeDlg() { var d = $('dialog'); if (d && d.open) d.close(); }
  var tt; function toast(m, undo) { var t = $('.xtoast'); if (!t) return; t.innerHTML = '<span>' + esc(m) + '</span>' + (undo ? '<button type="button" data-a="undo">Undo</button>' : ''); t.classList.add('on'); clearTimeout(tt); tt = setTimeout(function () { t.classList.remove('on'); }, undo ? 8000 : 3500); }
  function fail(e) {
    if (/sign-in expired/.test(e.message)) { return dialog('<h2>Please sign in again</h2><p>' + esc(e.message) + '</p>', [['Not now', 'x'], ['Sign in', 'signin', 's']]); }
    dialog('<h2>Something went wrong</h2><div class="xnote e">' + esc(e.message || 'Unknown problem.') + '</div><p>Your changes are still on this screen. Check your internet connection and try again.</p>', [['OK', 'x', 's']]);
  }
  function list() { var f = FORMS[S.page]; return { path: f.path + '.' + f.list.k, items: get(f.path + '.' + f.list.k), L: f.list }; }
  function remember() { S.undo = clone(S.draft); }
  function add(g) {
    if (g) { S.page = g; } var l = list(), item = clone(l.L.blank), i = l.L.top ? 0 : l.items.length; remember();
    if (S.page === 'experience') item.current = false;
    l.items.splice(i, 0, item); S.open = {}; S.open[l.path + '.' + i] = 1; draw(false); changed();
    var el = $('.xbody input,.xbody textarea,.xbody button'); if (el) { el.focus({ preventScroll: true }); el.closest('.xitem').scrollIntoView({ block: 'start' }); }
  }

  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a]'); if (!b) { if (root.classList.contains('xopen') && !e.target.closest('.xside')) menu(false); return; }
    var a = b.dataset.a, i = +b.dataset.i, l;
    switch (a) {
      case 'nav': menu(!root.classList.contains('xopen')); break;
      case 'addmenu': menu(false); dialog('<h2>What do you want to add?</h2><div class="xadd">' + [['work', 'Project', 1], ['strip', 'Screenshot', 2], ['certs', 'Certificate', 4], ['experience', 'Job', 3]].map(function (x) { return '<button type="button" data-a="quick" data-g="' + x[0] + '">' + svg(MENU[x[2]][2]) + x[1] + '</button>'; }).join('') + '</div>', [['Cancel', 'x']]); break;
      case 'go': closeDlg(); menu(false); S.page = b.dataset.g; S.open = {}; S.pvPage = null; if (window.innerWidth <= 1180) S.preview = false; draw(false); $('.xpage').focus({ preventScroll: true }); break;
      case 'quick': closeDlg(); if (window.innerWidth <= 1180) S.preview = false; add(b.dataset.g); break;
      case 'add': add(); break;
      case 'open': S.open[b.dataset.k] = !S.open[b.dataset.k]; draw(true); var again = $('[data-a=open][data-k="' + b.dataset.k + '"]'); if (again) again.focus({ preventScroll: true }); break;
      case 'up': case 'down': l = list(); remember(); var j = a === 'up' ? i - 1 : i + 1, x = l.items[i]; l.items[i] = l.items[j]; l.items[j] = x; S.open = {}; draw(true); changed(); break;
      case 'hide': l = list(); l.items[i].show = l.items[i].show === false; if (l.items[i].show) delete l.items[i].show; draw(true); changed(); break;
      case 'copy': l = list(); remember(); l.items.splice(i + 1, 0, clone(l.items[i])); S.open = {}; S.open[l.path + '.' + (i + 1)] = 1; draw(true); changed(); toast('Copied'); break;
      case 'del': l = list(); remember(); l.items.splice(i, 1); S.open = {}; draw(true); changed(); toast(cap(l.L.one) + ' deleted', true); break;
      case 'undo': if (S.undo) { S.draft = S.undo; S.undo = null; S.open = {}; draw(true); changed(); toast('Restored'); } break;
      case 'rowadd': if (!get(b.dataset.p2)) set(b.dataset.p2, []); get(b.dataset.p2).push(/(points|steps)$/.test(b.dataset.p2) ? { label: '', text: '' } : { label: '', before: '', after: '' }); draw(true); changed(); break;
      case 'rowdel': get(b.dataset.p2).splice(i, 1); draw(true); changed(); break;
      case 'pick': pick(b.dataset.p2, b.dataset.hide); break;
      case 'upmedia': pick('', 1); break;
      case 'noimg': remember(); set(b.dataset.p2, null); draw(true); changed(); toast('Image removed', true); break;
      case 'lib': target = { path: b.dataset.p2 }; dialog('<h2>Choose an image</h2><div class="xmedia">' + S.media.map(function (m, k) { return '<figure><button type="button" data-a="use" data-i="' + k + '" style="padding:0;border:0;background:none;width:100%;cursor:pointer"><img src="' + R.safeUrl(thumb(m.src)) + '" alt="' + esc(m.alt) + '"></button></figure>'; }).join('') + '</div>', [['Cancel', 'x']]); break;
      case 'use': remember(); var m = clone(S.media[i]); delete m.name; set(target.path, m); closeDlg(); draw(true); changed(); break;
      case 'mdel': S.media.splice(i, 1); draw(true); save(true).catch(function () { }); toast('Removed from the library. Pages using it keep it.'); break;
      case 'unbox': shot.boxes.pop(); paint($('.xcv')); break;
      case 'imgok': saveImage(b); break;
      case 'x': closeDlg(); break;
      case 'pv': menu(false); S.preview = !S.preview; draw(true); preview(true); break;
      case 'dev': S.device = b.dataset.d; draw(true); preview(true); break;
      case 'save': save().catch(function () { }); break;
      case 'publish': publish(); break;
      case 'pubok': doPublish(); break;
      case 'restore': dialog('<h2>Restore this version?</h2><p>' + when(S.history[i].at) + ' will become your draft. The website does not change until you publish.</p>', [['Cancel', 'x'], ['Restore', 'restoreok', 's', i]]); break;
      case 'restoreok': remember(); S.draft = upgrade(clone(S.history[i].data)); closeDlg(); draw(false); changed(); toast('Restored as a draft', true); break;
      case 'discard': dialog('<h2>Discard unpublished changes?</h2><p>Your draft goes back to what is on the website.</p>', [['Keep my changes', 'x'], ['Discard', 'discardok', 'r']]); break;
      case 'discardok': remember(); S.draft = upgrade(clone(S.published)); closeDlg(); draw(false); changed(); toast('Changes discarded', true); break;
      case 'export': var u = URL.createObjectURL(new Blob([JSON.stringify(pack(), null, 1)], { type: 'application/json' })), k = document.createElement('a'); k.href = u; k.download = 'portfolio-backup-' + new Date().toISOString().slice(0, 10) + '.json'; root.appendChild(k); k.click(); k.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 2000); break;
      case 'import': var fi = document.getElementById('sdx-json'); fi.value = ''; fi.click(); break;
      case 'signin': closeDlg(); signIn(); break;
    }
  });
  root.addEventListener('input', function (e) {
    var p = e.target.dataset && e.target.dataset.p; if (!p || e.target.type === 'checkbox' || e.target.tagName === 'SELECT') return;
    set(p, e.target.value); var mx = +e.target.dataset.max, c = e.target.closest('.xf') && e.target.closest('.xf').querySelector('.cnt');
    if (mx && c) { c.textContent = e.target.value.length + ' / ' + mx; c.classList.toggle('over', e.target.value.length > mx); }
    e.target.classList.toggle('bad', !!e.target.dataset.req && !e.target.value.trim());
    var it = e.target.closest('.xitem'); if (it) { l0(it, p); } changed();
  });
  function l0(el, p) { var f = FORMS[S.page]; if (!f || !f.list) return; var i = +p.split('.')[2], x = get(f.path + '.' + f.list.k)[i]; if (!x) return; el.querySelector('.tx b').textContent = f.list.name(x) || 'New ' + f.list.one; el.querySelector('.tx span').textContent = f.list.sub(x) || ''; }
  root.addEventListener('change', function (e) {
    if (e.target.id === 'sdx-file') return gotFile(e.target.files[0]);
    if (e.target.id === 'sdx-json') return readBackup(e.target.files[0]);
    var p = e.target.dataset && e.target.dataset.p; if (!p) return;
    if (e.target.type === 'checkbox') { set(p, e.target.checked); changed(); draw(true); }
    else if (e.target.tagName === 'SELECT') { set(p, e.target.value); changed(); if (e.target.dataset.re) draw(true); }
  });
  function readBackup(file) {
    if (!file) return; file.text().then(function (t) {
      var o = JSON.parse(t), d = upgrade(o.draft || o); if (!valid(d)) throw 0;
      remember(); S.draft = d; draw(false); changed(); toast('Backup loaded as a draft', true);
    }).catch(function () { toast('That file is not a dashboard backup.'); });
  }
  // Content saved before the service pages existed gets the new parts. Words you changed yourself are never replaced.
  // Runs on every load. Put changes to the saved format here.
  function upgrade(d) { return d; }
  function valid(d) { return !!d && Object.keys(DEF).every(function (k) { return k === 'v' || typeof d[k] === 'object' && d[k]; }) && ['services', 'strip', 'experience', 'process', 'work', 'certs'].every(function (k) { return Array.isArray(d[k].items); }) && Array.isArray(d.about.facts); }
  root.addEventListener('dragover', function (e) { e.preventDefault(); });
  root.addEventListener('drop', function (e) { e.preventDefault(); });
  document.addEventListener('keydown', function (e) { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (S.draft) save().catch(function () { }); } if (e.key === 'Escape' && root.classList.contains('xopen')) { menu(false); $('.xtab [data-a=nav]').focus(); } });
  window.addEventListener('beforeunload', function (e) { if (LIVE && localStorage.getItem(localKey)) { e.preventDefault(); } });

  /* ---------- Start ---------- */
  function start() {
    return Store.load().then(function (o) {
      var up = o && upgrade(o.draft, true);
      S.links = (o && o.links) || {}; S.draft = up && valid(up) ? up : clone(DEF); S.published = o ? o.published : null; S.publishedAt = o ? o.publishedAt : ''; S.history = (o && o.history) || []; S.media = (o && o.media) || []; S.rev = (o && o.rev) || 0;
      shell(); draw(false);
      var u = null; try { u = JSON.parse(localStorage.getItem(localKey)); } catch (e) { }
      if (LIVE && u && upgrade(u.draft, true) && valid(u.draft) && JSON.stringify(u.draft) !== JSON.stringify(S.draft)) { remember(); S.draft = u.draft; draw(false); toast('Unsaved changes from last time were brought back', true); }
    });
  }
  function login(msg) {
    root.innerHTML = '<div class="xlogin"><div class="xcard"><div class="xlogo" style="font-size:26px;margin-bottom:8px">' + esc(CFG.siteName) + '</div><h1 style="margin-bottom:10px">Portfolio dashboard</h1><p>Sign in with the Google account that owns this website.</p>' + (msg ? '<div class="xnote e" style="margin:16px 0 0;text-align:left">' + esc(msg) + '</div>' : '') + '<button type="button" class="xb s" data-a="signin">Sign in with Google</button></div></div>';
  }
  function gis(then) {
    if (window.google && google.accounts) return then && then();
    var s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; if (then) s.onload = then;
    s.onerror = function () { if (then) login('Google sign-in could not load. Check your internet connection.'); }; document.head.appendChild(s);
  }
  function signIn() {
    function go() {
      client = client || google.accounts.oauth2.initTokenClient({
        client_id: CFG.clientId, scope: 'https://www.googleapis.com/auth/blogger https://www.googleapis.com/auth/drive.file',
        callback: function (r) { if (r.error) return login('Sign-in was not completed.'); token = r.access_token; if (S.draft) return toast('Signed in'); start().catch(function (e) { login(e.message); }); },
        error_callback: function () { if (!S.draft) login('The sign-in window was closed.'); }
      });
      client.requestAccessToken();
    }
    gis(go);
  }
  var ni = document.createElement('meta'); ni.name = 'robots'; ni.content = 'noindex'; document.head.appendChild(ni);
  if (LIVE) { login(); gis(); } else start();
  window.__sdx = { state: S, problems: problems, todos: todos, weight: weight };
})();
