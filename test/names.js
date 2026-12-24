'use strict';
/**
 * The page's scripts share one set of names, but a tab's names only exist once its file has been loaded. This prints
 * every place that uses one too early. Fine are: a name with a stand-in (js-parts.js), and code that only runs once the
 * part is in: inside onPart('chess', …), withPart('chess', …), inTab('chess', …), need('chess').then(…), after
 * await need('chess'), in TAB_OPEN.chess / TAB_KEYS.chess, in an object with needs: ['chess'] (whoever uses it asks for
 * those first; code() is the exception), or listed in AFTER. build.test.js runs it: node --expose-internals test/names.js
 * (the flag is for the JavaScript parser that comes with Node, so the project needs no packages)
 */
const acorn = require('internal/deps/acorn/acorn/dist/acorn');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { SHELL, PARTS } = require('../src/build.js');
const read = f => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8');

// functions and methods that only run once that part is in
const AFTER = {
  'js-world.js drawWorldMap': ['map'],  // by initWorldMap, after need('map')
  'js-world.js worldZoom': ['map'],     // does nothing until drawWorldMap has run
  'js-admin-tab.js renderSpec': ['chess'], // chess is only watched through adminWatch and Versus.watch, which ask for it
  'js-together.js open': ['video', 'music'],   // asks for the one it's about to use, unless it's in
  'js-together.js follow': ['video', 'music'] // only has something to follow (this.item) once open() is done
};
// pieces of body.html outside the tabs that stay hidden until that part shows them
const AREAS = { dock: ['music'], 'review-modal': ['chess'], 'spec-modal': ['admin'] };

const problems = [], owner = { d3: 'map', topojson: 'map' }, files = [];
const load = (part, f) => {
  if (f === 'vendor.js') return;
  const code = read(f), ast = acorn.parse(code, { ecmaVersion: 'latest', locations: true });
  files.push({ part, f, code, ast });
};
SHELL.forEach(f => load(null, f));
for (const p in PARTS) PARTS[p].forEach(f => load(p, f));

const { TAB_PARTS, STAND_INS } = vm.runInNewContext(read('js-parts.js') + ';({ TAB_PARTS, STAND_INS })', { window: {} });
const standIn = {};
for (const p in STAND_INS) for (const n in STAND_INS[p]) standIn[n] = { part: p, value: STAND_INS[p][n] };

// every name a pattern declares: a, { a, b: [c = 1] }, ...rest
const names = p => !p ? [] : p.type === 'Identifier' ? [p.name] : p.type === 'ObjectPattern' ? p.properties.flatMap(x => names(x.value || x.argument))
  : p.type === 'ArrayPattern' ? p.elements.flatMap(names) : p.type === 'AssignmentPattern' ? names(p.left) : p.type === 'RestElement' ? names(p.argument) : [];
// a stand-in that's null is fine: the real thing starts as null too, so whoever uses it checks first
const canUse = (value, member) => !member || value === null || typeof value !== 'object' || member in value;
const isFn = n => /Function/.test(n.type);
const kids = n => Object.entries(n).flatMap(([k, v]) => k === 'loc' ? [] : (Array.isArray(v) ? v : [v]).filter(x => x && typeof x.type === 'string'));

const declared = {};
for (const { part, f, ast } of files) for (const n of ast.body) {
  for (const x of n.type === 'VariableDeclaration' ? n.declarations.flatMap(d => names(d.id)) : n.id ? [n.id.name] : []) {
    if (declared[x]) problems.push(`${f}:${n.loc.start.line} ${x} is already declared in ${declared[x]}`);
    declared[x] = f; if (part) owner[x] = part;
  }
}
for (const n in standIn) if (owner[n] !== standIn[n].part) problems.push(`js-parts.js: the stand-in ${n} is never replaced, because the ${standIn[n].part} part doesn't declare it`);

const strings = l => l.filter(a => a.type === 'Literal').map(a => a.value);
const callsNeed = n => n && n.type === 'CallExpression' && n.callee.name === 'need' ? strings(n.arguments) : null;
// names declared in a function or block, not looking inside functions in it
const local = (node, out = new Set()) => {
  for (const n of kids(node)) {
    if (n.type === 'VariableDeclaration') n.declarations.forEach(d => names(d.id).forEach(x => out.add(x)));
    if ((n.type === 'FunctionDeclaration' || n.type === 'ClassDeclaration') && n.id) out.add(n.id.name);
    if (!isFn(n)) local(n, out);
  }
  return out;
};
const awaits = (node, out = []) => {
  for (const n of kids(node)) {
    if (n.type === 'AwaitExpression' && callsNeed(n.argument)) out.push({ from: n.end, parts: callsNeed(n.argument) });
    if (!isFn(n)) awaits(n, out);
  }
  return out;
};

for (const { part, f, code, ast } of files) {
  const use = (name, member, pos, line, sure) => {
    const p = owner[name];
    if (!p || p === part || sure.some(s => s.parts.includes(p) && pos > s.from)) return;
    const s = standIn[name];
    if (s && canUse(s.value, member)) return;
    problems.push(`${f}:${line} ${name}${s ? '.' + member + ': its stand-in has no such thing' : ''} (${p})`);
  };
  const walk = (n, scopes, sure, up) => {
    if (n.type === 'Identifier') {
      if (!scopes.some(s => s.has(n.name))) use(n.name, up && up.type === 'MemberExpression' && !up.computed ? up.property.name : '', n.start, n.loc.start.line, sure);
      return;
    }
    if (n.type === 'TemplateLiteral' || (n.type === 'Literal' && typeof n.value === 'string')) handlers(code.slice(n.start, n.end), (name, member) => use(name, member, n.start, n.loc.start.line, sure));
    if (n.type === 'MemberExpression') { walk(n.object, scopes, sure, n); if (n.computed) walk(n.property, scopes, sure); return; }
    if (n.type === 'Property' || n.type === 'MethodDefinition' || n.type === 'PropertyDefinition') { if (n.computed) walk(n.key, scopes, sure); if (n.value) walk(n.value, scopes, sure); return; }
    if (n.type === 'LabeledStatement') return walk(n.body, scopes, sure);
    if (n.type === 'BreakStatement' || n.type === 'ContinueStatement') return;
    if (n.type === 'ObjectExpression') {
      const needs = n.properties.find(p => p.key && p.key.name === 'needs' && p.value.type === 'ArrayExpression');
      for (const p of n.properties) {
        const name = p.key && p.key.name, parts = [...(needs && name !== 'code' ? strings(needs.value.elements) : []), ...(AFTER[f + ' ' + name] || [])];
        walk(p, scopes, parts.length ? [...sure, { from: 0, parts }] : sure);
      }
      return;
    }
    if (isFn(n)) {
      if (n.id && AFTER[f + ' ' + n.id.name]) sure = [...sure, { from: 0, parts: AFTER[f + ' ' + n.id.name] }];
      const own = local(n.body, new Set(['arguments', ...n.params.flatMap(names), ...(n.id ? [n.id.name] : [])]));
      const inside = [...sure, ...awaits(n.body)];
      n.params.forEach(p => walk(p, [own, ...scopes], inside)); walk(n.body, [own, ...scopes], inside);
      return;
    }
    if (n.type === 'CatchClause') return walk(n.body, [new Set(names(n.param)), ...scopes], sure);
    if (n.type === 'CallExpression') {
      const c = n.callee;
      const parts = ['onPart', 'withPart', 'inTab'].includes(c.name) ? strings(n.arguments) : c.type === 'MemberExpression' && c.property.name === 'then' ? callsNeed(c.object) : null;
      if (parts) { walk(c, scopes, sure); n.arguments.forEach(a => walk(a, scopes, [...sure, { from: 0, parts }])); return; }
    }
    if (n.type === 'VariableDeclarator' && (n.id.name === 'TAB_OPEN' || n.id.name === 'TAB_KEYS')) {
      for (const p of n.init.properties) walk(p.value, scopes, [...sure, { from: 0, parts: TAB_PARTS[p.key.name] || [] }]);
      return;
    }
    const inner = /Block|For|Switch/.test(n.type) ? [local(n), ...scopes] : scopes;
    kids(n).forEach(k => walk(k, inner, sure, n));
  };
  const top = local(ast);
  ast.body.forEach(n => walk(n, [top], []));
}

// names in onclick="…" and friends
function handlers(html, use) {
  for (const h of html.matchAll(/\bon[a-z]+=\\?"([^"]*)"/g)) for (const m of h[1].matchAll(/(?<![.\w$'-])([A-Za-z_$][\w$]*)(?:\.([\w$]+))?/g)) use(m[1], m[2] || '');
}
let area = [], tag = '', depth = 0;
read('body.html').split('\n').forEach((l, i) => {
  const at = !tag && l.match(/<(section|div)\b[^>]*\bid="(?:section-)?([\w-]+)"/), parts = at && (at[1] === 'section' ? TAB_PARTS : AREAS)[at[2]];
  if (parts) { area = parts; tag = at[1]; depth = 0; }
  handlers(l, (name, member) => {
    const p = owner[name], s = standIn[name];
    if (!p || area.includes(p) || (s && canUse(s.value, member))) return;
    problems.push(`body.html:${i + 1} ${name}${member ? '.' + member : ''} (${p})`);
  });
  if (tag) { depth += l.split('<' + tag).length - l.split('</' + tag).length; if (!depth) { area = []; tag = ''; } }
});

if (problems.length) { console.log(problems.join('\n')); process.exitCode = 1; }
