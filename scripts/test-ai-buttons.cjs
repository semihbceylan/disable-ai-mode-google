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
	assert.equal(rules.length, 2);
	for (const rule of rules) assert.match(rule, /^html\.ext-hide-ai-buttons:not\(\.ext-ai-mode-page\) form /);
});
