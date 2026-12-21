import { readFileSync, readdirSync } from 'node:fs';
import { posix, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = path => readFileSync(join(root, path), 'utf8').replace(/^\uFEFF/, '').replaceAll('\r\n', '\n');
const languages = ['zh', 'en'];
const terms = JSON.parse(read('terminology.json'));
const excerpts = JSON.parse(read('scripts/excerpts.json'));
const issues = [];
const check = (test, info) => { if (!test) issues.push(info); };
const same = (a, b, info) => check(JSON.stringify(a) === JSON.stringify(b), info);
const fence = /^```([^\n]*)\n([\s\S]*?)^```[ \t]*$/gm;
const files = new Map();
let links = 0;
let blocks = 0;

function navigation(lang) {
	const toc = read(lang + '/SUMMARY.md');
	const pages = [];
	const structure = [];
	for (const line of toc.split('\n')) {
		if (!line.trim() || line.startsWith('# ')) continue;
		if (line === '***') {
			structure.push(['divider']);
			continue;
		}
		const group = line.match(/^## .*\bid="([^"]+)"/);
		if (group) {
			structure.push(['section', group[1]]);
			continue;
		}
		const item = line.match(/^( *)[*+-] \[.+?\]\(([^)]+\.md)\)\s*$/);
		assert(item && !(item[1].length % 2), lang + '/SUMMARY.md invalid entry ' + line);
		pages.push(item[2]);
		structure.push([item[1].length, item[2]]);
	}
	assert(pages[0] === 'README.md' && pages.length === new Set(pages).size, lang + ' home or duplicate page');
	const inventory = new Set(readdirSync(join(root, lang), { recursive: true }).map(value => value.replaceAll('\\', '/')));
	files.set(lang, inventory);
	for (const path of inventory) {
		if (path.endsWith('.md') && !['SUMMARY.md', 'AGENTS.md', 'DOCUMENTATION-PLAN.md'].includes(path)) {
			check(pages.includes(path), lang + '/' + path + ' missing from SUMMARY.md');
		}
	}
	for (const page of pages) assert(inventory.has(page), lang + '/' + page + ' missing or wrong case');
	return { pages, structure };
}

function checkPage(lang, page) {
	const path = lang + '/' + page;
	const doc = read(path);
	const header = doc.match(/^---\n([\s\S]*?)\n---\n/);
	assert(header, path + ' missing frontmatter');
	let metadata;
	try {
		metadata = parse(header[1]);
	} catch (error) {
		throw new Error(path + ' ' + error.message);
	}
	check(typeof metadata.description === 'string' && metadata.description.trim() && metadata.icon, path + ' description/icon');
	const body = doc.slice(header[0].length);
	const prose = body.replace(fence, '');
	check(!prose.includes('```'), path + ' unclosed code fence');
	check((prose.match(/^# .+/gm) || []).length === 1, path + ' needs one H1');
	const stack = [];
	for (const [, tag] of prose.matchAll(/\{%\s*([\w-]+)/g)) {
		if (tag.startsWith('end')) check(stack.pop() === tag.slice(3), path + ' unexpected ' + tag);
		else if (!['embed', 'file', 'include', 'icon', 'break', 'space', 'button'].includes(tag)) stack.push(tag);
	}
	check(!stack.length, path + ' unclosed ' + stack.join(', '));
	for (const [, url] of prose.matchAll(/(?:\]\(\s*<?|(?:href|src|url)=["'])([^\s<>"')]+)/g)) {
		if (/^(?:[a-z][\w+.-]*:|#|\/\/)/i.test(url)) continue;
		const target = posix.normalize(posix.join(posix.dirname(page), decodeURIComponent(url.split(/[?#]/)[0])));
		check(!url.startsWith('/') && files.get(lang).has(target), path + ' broken link ' + url);
		if (target.endsWith('.md')) check(pages.includes(target), path + ' unpublished target ' + target);
		links++;
	}
	const references = [...prose.matchAll(/^(?:来源：|Source: )\[.*?\]\(([^)]+)\)/gm)].map(match => match[1]);
	const expected = excerpts.filter(item => item.page === page).map(({ repo, file, commit, start, end }) =>
		'https://github.com/Zongsoft/' + repo + '/blob/' + commit + '/' + file + '#L' + start + '-L' + end);
	same(references.sort(), expected.sort(), path + ' check scripts/excerpts.json');
	const samples = [...body.matchAll(fence)].map(([, type, code]) => {
		check(type.trim().length, path + ' unlabeled code');
		blocks++;
		// Diagrams and prose trees have localized labels. PowerShell comments are translatable.
		if (type === 'mermaid' || type === 'text') return [type];
		if (type === 'powershell') code = code.replace(/^\s*# .*$/gm, '');
		return [type, code];
	});
	return { samples, icon: metadata.icon, prose };
}

// The existing site's keys identify its spaces across Git Sync imports.
const { site } = parse(read('gitbook-docs.yaml'));
const [section] = site.structure;
assert(site.structure.length === 1 && section.type === 'section' && section.key === 'section-1' &&
	section.path === 'documentation' && section.default && section.children.length === 2, 'Check GitBook site structure');
for (const [language, key] of [['zh', 'space-1'], ['en', 'space-2']]) {
	const space = section.children.find(child => child.key === key);
	assert(space?.type === 'space' && space.path === language && space.content.language === language &&
		space.content.directory === './' + language && Boolean(space.default) === (language === 'zh'),
		'Check GitBook mapping for ' + language);
}

for (const key of ['zh', 'en', 'api']) {
	const values = terms.map(term => term[key]?.trim());
	assert(terms.length && values.every(Boolean) && new Set(values).size === values.length, 'Invalid glossary ' + key);
}
const [{ pages, structure }, english] = languages.map(navigation);
same(structure, english.structure, 'SUMMARY.md page order, levels or group identifiers differ');
for (const item of excerpts) check(pages.includes(item.page), 'Unknown excerpt page ' + item.page);
for (const page of pages) {
	const [zh, en] = languages.map(lang => checkPage(lang, page));
	same(zh.samples, en.samples, page + ' translated code differs');
	same(zh.icon, en.icon, page + ' icons differ');
	for (const { api } of terms) {
		const marker = '`' + api + '`';
		check(zh.prose.includes(marker) === en.prose.includes(marker), page + ' check API term ' + api);
	}
}
if (issues.length) {
	console.error(issues.join('\n'));
	process.exitCode = 1;
} else {
	console.log('Verified ' + pages.length + ' page pairs, ' + links + ' local links, ' + blocks + ' code blocks and ' + terms.length + ' glossary entries.');
}
