const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../content.js'), 'utf8');

function loadPage(href, enabled = false, session = new Map()) {
	let onClick;
	const redirects = [];
	const frames = [];
	let onSettingsChanged;
	let onMutation;
	let readSettings;
	const stored = { preferWebResults: enabled };
	const location = {
		get href() { return href; },
		get hostname() { return new URL(href).hostname; },
		get pathname() { return new URL(href).pathname; },
		get search() { return new URL(href).search; },
		replace(url) { redirects.push(url); }
	};
	const document = {
		documentElement: { classList: { toggle() {} } },
		querySelector: () => null,
		querySelectorAll: () => [],
		addEventListener(type, callback) { if (type === 'click') onClick = callback; }
	};
	const sessionStorage = {
		getItem: key => session.has(key) ? session.get(key) : null,
		setItem: (key, value) => session.set(key, String(value))
	};
	vm.runInNewContext(source, {
		URL, URLSearchParams, location, document, sessionStorage, setTimeout() {},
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
		// Clicks a link and then loads its page in the same tab, as Google's tabs do
		follow(url) {
			onClick?.({ target: { closest: () => ({ href: url }) } });
			const next = loadPage(url, stored.preferWebResults, session);
			next.flush();
			return next;
		},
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

const SEARCH = 'https://www.google.com/search?q=';

test('the All tab works from Web results, including its later pages', () => {
	const all = loadPage(`${SEARCH}test&udm=14`, true).follow(`${SEARCH}test&source=lnms`);
	assert.deepEqual(all.redirects, []);
	assert.deepEqual(all.follow(`${SEARCH}test&start=10`).redirects, []);
});

test('the All tab works from Images, Videos and News', () => {
	for (const view of ['udm=2', 'udm=7', 'tbm=nws']) {
		const all = loadPage(`${SEARCH}test&${view}`, true).follow(`${SEARCH}test`);
		assert.deepEqual(all.redirects, [], view);
	}
});

test('after choosing All, a new search goes to Web again', () => {
	const all = loadPage(`${SEARCH}test&udm=14`, true).follow(`${SEARCH}test`);
	assert.deepEqual(all.follow(`${SEARCH}other`).redirects, [`${SEARCH}other&udm=14`]);
});

test('links to a different search, such as spelling fixes, stay in Web', () => {
	const fixed = loadPage(`${SEARCH}tset&udm=14`, true).follow(`${SEARCH}test`);
	assert.deepEqual(fixed.redirects, [`${SEARCH}test&udm=14`]);
});

test('with the setting off, clicks are not remembered', () => {
	const session = new Map();
	loadPage(`${SEARCH}test&udm=14`, false, session).follow(`${SEARCH}test`);
	assert.equal(session.size, 0);
});

test('cached settings apply at once but never cause a redirect on their own', () => {
	const redirects = [];
	const applied = [];
	let answer;
	const saved = {};
	vm.runInNewContext(source, {
		URL, URLSearchParams, setTimeout() {},
		location: {
			href: `${SEARCH}test`, pathname: '/search', search: '?q=test', hostname: 'www.google.com',
			replace(url) { redirects.push(url); }
		},
		localStorage: {
			getItem: () => JSON.stringify({ preferWebResults: true, aiSidebarHidden: true }),
			setItem(key, value) { saved[key] = JSON.parse(value); }
		},
		sessionStorage: { getItem: () => null },
		document: {
			documentElement: { classList: { toggle(name, on) { if (on) applied.push(name); } } },
			querySelector: () => null, querySelectorAll: () => [], addEventListener() {}
		},
		window: { addEventListener() {} },
		requestAnimationFrame() {},
		MutationObserver: class { observe() {} },
		chrome: { storage: {
			sync: { get(defaults, callback) { answer = () => callback({ ...defaults }); } },
			onChanged: { addListener() {} }
		} }
	});
	assert.ok(applied.includes('ext-hide-ai-sidebar'));
	answer();
	assert.deepEqual(redirects, []);
	assert.equal(saved.extSettings.preferWebResults, false);
});

test('the All page is covered while a search is sent to Web', () => {
	const css = fs.readFileSync(path.join(__dirname, '../content.css'), 'utf8');
	assert.match(css, /html\.ext-redirecting body \{\s*visibility: hidden !important;/);
	const body = source.slice(source.indexOf('function redirectToWebResults'), source.indexOf('location.replace(url.href)'));
	assert.match(body, /toggle\(REDIRECTING_CLASS, true\)/);
	assert.match(body, /setTimeout\(.*REDIRECTING_CLASS, false\), \d+\)/);
	const refresh = source.slice(source.indexOf('function refreshSettings'));
	assert.ok(refresh.indexOf('applyClasses()') < refresh.indexOf('redirectToWebResults()'));
});
