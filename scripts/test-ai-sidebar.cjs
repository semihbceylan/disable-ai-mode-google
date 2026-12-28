const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('Hide AI Sidebar is off by default everywhere', () => {
	assert.match(read('content.js'), /aiSidebarHidden: false/);
	assert.match(read('popup.js'), /aiSidebarHidden: false/);
	assert.match(read('popup.html'), /<input type="checkbox" id="ai-sidebar-toggle">/);
});

test('every sidebar rule needs the setting and leaves the AI Mode page alone', () => {
	const rules = read('content.css').split('\n').filter(line => line.includes('ext-hide-ai-sidebar'));
	assert.ok(rules.length > 5);
	for (const rule of rules) assert.match(rule, /^\t?html\.ext-hide-ai-sidebar:not\(\.ext-ai-mode-page\) /);
});
