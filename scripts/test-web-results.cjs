const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../content.js'), 'utf8');

function loadPage(href, enabled = false) {
	const redirects = [];
	const frames = [];
	let onSettingsChanged;
	let onMutation;
	let readSettings;
	const stored = { preferWebResults: enabled };
	const location = {
		get href() { return href; },
		get pathname() { return new URL(href).pathname; },
		get search() { return new URL(href).search; },
		replace(url) { redirects.push(url); }
	};
	const document = {
		documentElement: { classList: { toggle() {} } },
		querySelector: () => null,
		querySelectorAll: () => [],
		addEventListener() {}
	};
	vm.runInNewContext(source, {
		URL, URLSearchParams, location, document,
		window: { addEventListener() {} },
		requestAnimationFrame: callback => frames.push(callback),
		MutationObserver: class {
			constructor(callback) { onMutation = callback; }
			observe() {}
		},
		chrome: {
			storage: {
				sync: { get(defaults, callback) { readSettings = () => callback({ ...defaults, ...stored }); } },
				onChanged: { addListener(callback) { onSettingsChanged = callback; } }
			}
		}
	});
	readSettings();
	return {
		redirects,
		setEnabled(value) {
			stored.preferWebResults = value;
			onSettingsChanged({}, 'sync');
			readSettings();
		},
		navigate(url) { href = url; onMutation(); },
		flush() { while (frames.length) frames.shift()(); }
	};
}

test('off by default: ordinary searches are unchanged', () => {
	const page = loadPage('https://www.google.com/search?q=test');
	page.flush();
	assert.deepEqual(page.redirects, []);
});

test('enabled: ordinary searches redirect once, preserving query, filters and hash', () => {
	const page = loadPage('https://www.google.com.tr/search?q=test&start=10&tbs=qdr:d#results', true);
	page.flush();
	assert.deepEqual(page.redirects, [
		'https://www.google.com.tr/search?q=test&start=10&tbs=qdr%3Ad&udm=14#results'
	]);
});

test('explicit All view redirects to Web', () => {
	const page = loadPage('https://www.google.com/search?q=test&udm=0', true);
	assert.equal(new URL(page.redirects[0]).searchParams.get('udm'), '14');
});

test('homepage, non-search pages, empty queries and explicit views stay unchanged', () => {
	for (const suffix of [
		'/', '/preferences?q=test', '/search', '/search?q=', '/search?q=%20',
		'/search?q=test&udm=14', '/search?q=test&udm=50',
		'/search?q=test&udm=2', '/search?q=test&udm=7',
		'/search?q=test&udm=unknown', '/search?q=test&tbm=isch',
		'/search?q=test&tbm=nws', '/search?q=test&tbm=vid'
	]) {
		const page = loadPage(`https://www.google.com${suffix}`, true);
		page.flush();
		assert.deepEqual(page.redirects, [], suffix);
	}
});

test('enabling the separate setting switches an open ordinary search', () => {
	const page = loadPage('https://www.google.com/search?q=test');
	page.flush();
	page.setEnabled(true);
	page.flush();
	assert.equal(page.redirects.length, 1);
});

test('disabling stops redirects without forcing Web back to All', () => {
	const page = loadPage('https://www.google.com/search?q=test&udm=14', true);
	page.flush();
	page.setEnabled(false);
	page.flush();
	page.navigate('https://www.google.com/search?q=next');
	page.flush();
	assert.deepEqual(page.redirects, []);
});

test('same-document searches are checked on DOM updates', () => {
	const page = loadPage('https://www.google.com/', true);
	page.flush();
	page.navigate('https://www.google.com/search?q=next');
	page.flush();
	assert.deepEqual(page.redirects, ['https://www.google.com/search?q=next&udm=14']);
});
