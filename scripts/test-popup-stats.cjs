const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../popup.js'), 'utf8');

function loadPopup(mode, moved, statsFirst = false) {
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
				set(items) { settingsWrites.push(items.mode); }
			},
			local: {
				get(defaults, callback) { readStats = () => callback({ ...defaults, aiTabsHidden: 12, aiTabsMoved: moved }); },
				set(items) { localWrites.push(items); }
			},
			onChanged: { addListener(callback) { changed = callback; } }
		} }
	});
	document.listeners.DOMContentLoaded();
	for (const read of statsFirst ? [readStats, readSettings] : [readSettings, readStats]) read();
	return {
		stat: getElement('stat-aiTabsMoved'),
		number: getElement('#stat-aiTabsMoved .stat-num'),
		settingsWrites, localWrites,
		select(value) {
			radios.forEach(radio => { radio.checked = radio.value === value; });
			radios.find(radio => radio.checked).listeners.change({ target: { value } });
		},
		updateMoved(value) { changed({ aiTabsMoved: { newValue: value } }, 'local'); }
	};
}

for (const statsFirst of [false, true]) {
	test(`Hide suppresses a saved moved count regardless of load order (statsFirst=${statsFirst})`, () => {
		const popup = loadPopup('hide', 1234, statsFirst);
		assert.equal(popup.stat.hidden, true);
		assert.equal(popup.number.textContent, '1,234');
		assert.deepEqual(popup.localWrites, []);
	});
}

test('switching modes preserves totals and reveals the latest moved count', () => {
	const popup = loadPopup('relocate', 42);
	assert.equal(popup.stat.hidden, false);
	popup.select('hide');
	assert.equal(popup.stat.hidden, true);
	popup.updateMoved(43);
	assert.equal(popup.stat.hidden, true);
	popup.select('relocate');
	assert.equal(popup.stat.hidden, false);
	assert.equal(popup.number.textContent, '43');
	assert.deepEqual(popup.settingsWrites, ['hide', 'relocate']);
	assert.deepEqual(popup.localWrites, []);
});

test('Move to End shows zero before the first move', () => {
	const popup = loadPopup('relocate', 0);
	assert.equal(popup.stat.hidden, false);
	assert.equal(popup.number.textContent, '0');
});

test('Show keeps its existing behavior: only display moved totals once used', () => {
	assert.equal(loadPopup('show', 0).stat.hidden, true);
	assert.equal(loadPopup('show', 42).stat.hidden, false);
});
