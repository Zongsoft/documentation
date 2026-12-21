import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../', import.meta.url));
const excerpts = JSON.parse(readFileSync(join(root, 'scripts/excerpts.json'), 'utf8'));
const remote = process.argv.includes('--fetch');
const base = remote ? mkdtempSync(join(tmpdir(), 'zongsoft-docs-')) : resolve(root, '..');
const repositories = ['framework', 'discussions', 'hosting'];
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 16 << 20 });
const text = value => value.replace(/^\uFEFF/, '').replaceAll('\r\n', '\n');
const sources = new Map();

function normalize(code) {
	const lines = text(code).replace(/\n$/, '').split('\n');
	const indent = Math.min(...lines.filter(line => line.trim()).map(line => line.match(/^\t*/)[0].length));
	return lines.map(line => line.slice(indent)).join('\n').trimEnd();
}

function check(record) {
	const { page, repo, commit, file, start, end } = record;
	assert(repositories.includes(repo) && /^[0-9a-f]{40}$/.test(commit), page);
	assert(![file, page].some(path => path.includes('..') || /[:\\\r\n]/.test(path) || path.startsWith('/')), file);
	const object = commit + ':' + file;
	const key = repo + '/' + object;
	if (!sources.has(key)) sources.set(key, text(git(join(base, repo), 'cat-file', 'blob', object)).split('\n'));
	const lines = sources.get(key);
	assert(Number.isInteger(start) && Number.isInteger(end) && start > 0 && end >= start && end <= lines.length, key);
	const expected = normalize(lines.slice(start - 1, end).join('\n'));
	const link = 'https://github.com/Zongsoft/' + repo + '/blob/' + commit + '/' + file + '#L' + start + '-L' + end;
	for (const lang of ['zh', 'en']) {
		const doc = text(readFileSync(join(root, lang, page), 'utf8'));
		const parts = doc.split('](' + link + ')');
		assert(parts.length > 1, lang + '/' + page + ' is missing ' + link);
		for (const part of parts.slice(1)) {
			const sample = part.match(/^[^\n]*\n\s*(?:\{% code [^\n]+\n)?```[^\n]+\n([\s\S]+?)\n```/);
			assert(sample && normalize(sample[1]) === expected, lang + '/' + page + ' differs from ' + link);
		}
	}
}

try {
	if (remote) {
		for (const name of repositories) {
			const refs = [...new Set(excerpts.filter(item => item.repo === name).map(item => item.commit))];
			assert(refs.length && refs.every(ref => /^[a-f0-9]{40}$/.test(ref)));
			git(base, 'init', '--bare', '--quiet', name);
			git(join(base, name), 'fetch', '--quiet', '--no-tags', '--depth=1', 'https://github.com/Zongsoft/' + name + '.git', ...refs);
		}
	}
	assert(excerpts.length > 0, 'No excerpts registered');
	for (const record of excerpts) check(record);
	console.log('Verified ' + excerpts.length + ' source excerpts in each language against ' + sources.size + ' committed files.');
} finally {
	if (remote) rmSync(base, { recursive: true, force: true });
}
