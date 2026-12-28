const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const css = fs.readFileSync(path.join(__dirname, '../content.css'), 'utf8');

test('homepage AI shortcuts are hidden, "I\'m Feeling Lucky" is not', () => {
	const ids = [...css.matchAll(/\[role="button"\]\[data-azi="(\d+)"\]/g)].map(match => match[1]);
	assert.deepEqual(ids.sort(), ['5', '6', '7']);
});

test('the "+" rule stays inside the search form, away from the More tab and result filters', () => {
	const rules = css.split('\n').filter(line => line.startsWith('html') && line.includes('oYxtQd'));
	assert.equal(rules.length, 3);
	for (const rule of rules) assert.match(rule, /^html\.ext-hide-ai-buttons:not\(\.ext-ai-mode-page\) form /);
});

test('the normal search arrow on the homepage stays visible while typing', () => {
	const rules = css.split('\n').filter(line => line.startsWith('html') && line.includes('B6rgad'));
	assert.deepEqual(rules.map(rule => rule.split(' ').slice(1).join(' ').replace(/,$/, '')), [
		'[jsname="B6rgad"]:not(:has([jsname="Og0Znf"]:not([aria-pressed])))',
		'[jsname="B6rgad"] [jsname="Evvtdf"]'
	]);
	const js = fs.readFileSync(path.join(__dirname, '../content.js'), 'utf8');
	assert.match(js, /if \(btn\.matches\('\[jsname="Og0Znf"\]'\)\) return;/);
});
