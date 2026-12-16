const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../popup.js'), 'utf8');

function loadPopup(mode, totals = {}, statsFirst = false) {
	function element() {
		return {
			listeners: {},
			classList: { remove() {} },
			addEventListener(type, callback) { this.listeners[type] = callback; }
		};
	}
	const elements = new Map();
	const getElement = id => {
		if (!elements.has(id)) elements.set(id, element());
		return elements.get(id);
	};
	const radios = ['hide', 'relocate', 'show'].map(value => ({ ...element(), value, checked: value === 'hide' }));
	const document = {
		...element(), body: element(),
		getElementsByName: () => radios,
		getElementById: getElement,
		querySelector: getElement
	};
	const settingsWrites = [];
	const toggleWrites = [];
	const localWrites = [];
	let readSettings, readStats, changed;
	vm.runInNewContext(source, {
		document,
		chrome: { storage: {
			sync: {
				get(defaults, callback) {
					readSettings = () => {
						// A real radio group unchecks its previous selection automatically.
						radios.forEach(radio => { radio.checked = false; });
						callback({ ...defaults, mode });
					};
				},
				set(items) {
					if ('mode' in items) settingsWrites.push(items.mode);
					else toggleWrites.push({ ...items });
				}
			},
			local: {
				get(defaults, callback) { readStats = () => callback({ ...defaults, ...totals }); },
				set(items) { localWrites.push(items); }
			},
			onChanged: { addListener(callback) { changed = callback; } }
		} }
	});
	document.listeners.DOMContentLoaded();
	for (const read of statsFirst ? [readStats, readSettings] : [readSettings, readStats]) read();
	return {
		stat: key => getElement(`stat-${key}`),
		number: key => getElement(`#stat-${key} .stat-num`).textContent,
		toggle: id => getElement(id),
		settingsWrites, toggleWrites, localWrites,
		select(value) {
			radios.forEach(radio => { radio.checked = radio.value === value; });
			radios.find(radio => radio.checked).listeners.change({ target: { value } });
		},
		setToggle(id, checked) {
			const el = getElement(id);
			el.checked = checked;
			el.listeners.change();
		},
		updateTotals(items) {
			changed(Object.fromEntries(Object.entries(items).map(([key, value]) => [key, { newValue: value }])), 'local');
		}
	};
}

function assertVisibility(popup, mode) {
	assert.notEqual(popup.stat('overviewsHidden').hidden, true);
	assert.equal(popup.stat('aiTabsHidden').hidden, mode !== 'hide');
	assert.equal(popup.stat('aiTabsMoved').hidden, mode !== 'relocate');
}

for (const mode of ['hide', 'relocate', 'show']) {
	for (const statsFirst of [false, true]) {
		for (const total of [0, 1234]) {
			test(`${mode}: only relevant counters show (total=${total}, statsFirst=${statsFirst})`, () => {
				const totals = { overviewsHidden: total, aiTabsHidden: total, aiTabsMoved: total };
				const popup = loadPopup(mode, totals, statsFirst);
				assertVisibility(popup, mode);
				for (const key of Object.keys(totals)) {
					assert.equal(popup.number(key), total ? '1,234' : '0');
				}
				assert.deepEqual(popup.localWrites, []);
			});
		}
	}
}

test('switching all modes preserves saved totals and updates received while hidden', () => {
	const popup = loadPopup('hide', { overviewsHidden: 100, aiTabsHidden: 12, aiTabsMoved: 42 });
	for (const mode of ['relocate', 'show', 'hide']) {
		popup.select(mode);
		assertVisibility(popup, mode);
	}
	popup.updateTotals({ overviewsHidden: 101, aiTabsHidden: 13, aiTabsMoved: 43 });
	assertVisibility(popup, 'hide');
	for (const mode of ['show', 'relocate', 'hide']) {
		popup.select(mode);
		assertVisibility(popup, mode);
		assert.equal(popup.number('overviewsHidden'), '101');
		assert.equal(popup.number('aiTabsHidden'), '13');
		assert.equal(popup.number('aiTabsMoved'), '43');
	}
	assert.deepEqual(popup.settingsWrites, ['relocate', 'show', 'hide', 'show', 'relocate', 'hide']);
	assert.deepEqual(popup.localWrites, []);
});

test('AI sidebar toggle defaults to enabled and persists changes', () => {
	const popup = loadPopup('hide');
	assert.equal(popup.toggle('ai-sidebar-toggle').checked, true);
	popup.setToggle('ai-sidebar-toggle', false);
	popup.setToggle('ai-sidebar-toggle', true);
	assert.deepEqual(popup.toggleWrites, [
		{ aiSidebarHidden: false },
		{ aiSidebarHidden: true }
	]);
});
