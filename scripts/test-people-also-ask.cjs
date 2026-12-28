const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const PAA = 'div[jscontroller="Da4hkd"]';
const EXCLUDED = `:not(${PAA} *)`;

function element(contains = [], parent = null) {
	return {
		dataset: {}, display: '',
		style: {
			getPropertyValue: () => '', getPropertyPriority: () => '', removeProperty() {},
			setProperty(name, value) { this.owner.display = value; }
		},
		querySelector: selector => contains.includes(selector) ? {} : null,
		closest: selector => selector === '.MjjYud' ? parent : null
	};
}

// Runs content.js on a page with one AI Overview inside the given result block
function run(block) {
	const overview = element([], block);
	for (const el of [overview, block]) el.style.owner = el;
	const queries = [];
	const frames = [];
	vm.runInNewContext(read('content.js'), {
		URL, URLSearchParams,
		location: { href: 'https://www.google.com/search?q=a', pathname: '/search', search: '?q=a' },
		document: {
			documentElement: { classList: { toggle() {} } },
			querySelector: () => null,
			querySelectorAll(selector) {
				queries.push(selector);
				return selector.includes('ZLxsqf') ? [overview] : [];
			},
			addEventListener() {}
		},
		window: { addEventListener() {} },
		requestAnimationFrame: callback => frames.push(callback),
		MutationObserver: class { observe() {} },
		chrome: { storage: {
			sync: { get: (defaults, callback) => Promise.resolve().then(() => callback(defaults)) },
			local: { get() {}, set() {} },
			onChanged: { addListener() {} }
		} }
	});
	return new Promise(resolve => setImmediate(() => {
		while (frames.length) frames.shift()();
		resolve({ overview, queries });
	}));
}

test('an AI Overview in its own block hides the whole block', async () => {
	const block = element();
	await run(block);
	assert.equal(block.display, 'none');
});

test('a block that also holds "People also ask" stays visible', async () => {
	const block = element([PAA]);
	const { overview } = await run(block);
	assert.equal(block.display, '');
	assert.equal(overview.display, 'none');
});

test('content.js never matches AI answers inside "People also ask"', async () => {
	const { queries } = await run(element());
	const selectors = queries.find(q => q.includes('ZLxsqf')).split(', ');
	assert.equal(selectors.length, 4);
	for (const selector of selectors) assert.ok(selector.endsWith(EXCLUDED), selector);
});

test('content.css never matches AI answers inside "People also ask"', () => {
	const section = read('content.css').split('/* 2.')[0];
	const markers = section.match(/div\[(?:jsname|data-query-type|id\^)="?[^\]]+\](?::not\(div\[jscontroller="Da4hkd"\] \*\))?/g);
	assert.ok(markers.length >= 7);
	for (const marker of markers) assert.ok(marker.endsWith(EXCLUDED), marker);
});
