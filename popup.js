document.addEventListener('DOMContentLoaded', () => {
	const modeRadios = document.getElementsByName('ai-mode');
	const toggles = {
		aiOverviewDisabled: document.getElementById('ai-overview-toggle'),
		aiButtonsHidden: document.getElementById('ai-buttons-toggle'),
		aiSidebarHidden: document.getElementById('ai-sidebar-toggle'),
		peopleAlsoAskHidden: document.getElementById('paa-toggle'),
		preferWebResults: document.getElementById('web-results-toggle')
	};

	chrome.storage.sync.get({
		aiOverviewDisabled: true,
		mode: 'hide',
		aiButtonsHidden: true,
		aiSidebarHidden: false,
		peopleAlsoAskHidden: false,
		preferWebResults: false
	}, (items) => {
		for (const [key, toggle] of Object.entries(toggles)) {
			toggle.checked = items[key];
		}
		const selectedRadio = Array.from(modeRadios).find(r => r.value === items.mode);
		if (selectedRadio) selectedRadio.checked = true;
		updateStatVisibility();

		// Apply the saved state without animating, then turn animations back on.
		void document.body.offsetHeight;
		document.body.classList.remove('preload');
	});

	for (const [key, toggle] of Object.entries(toggles)) {
		toggle.addEventListener('change', () => {
			chrome.storage.sync.set({ [key]: toggle.checked });
		});
	}

	modeRadios.forEach(radio => {
		radio.addEventListener('change', (e) => {
			chrome.storage.sync.set({
				mode: e.target.value
			});
			updateStatVisibility();
		});
	});

	// Blocked-so-far counters, written by the content script
	const stats = { overviewsHidden: 0, aiTabsHidden: 0, aiTabsMoved: 0 };
	const numberFormat = new Intl.NumberFormat('en-US');

	function selectedMode() {
		const checked = Array.from(modeRadios).find(r => r.checked);
		return checked ? checked.value : 'hide';
	}

	// Show only the tab counter for the selected mode, keeping all saved totals.
	function updateStatVisibility() {
		const mode = selectedMode();
		document.getElementById('stat-aiTabsHidden').hidden = mode !== 'hide';
		document.getElementById('stat-aiTabsMoved').hidden = mode !== 'relocate';
	}

	function renderStats(items) {
		for (const key of Object.keys(stats)) {
			if (key in items) stats[key] = items[key];
			document.querySelector(`#stat-${key} .stat-num`).textContent = numberFormat.format(stats[key]);
		}
		updateStatVisibility();
	}

	chrome.storage.local.get(stats, renderStats);

	chrome.storage.onChanged.addListener((changes, area) => {
		if (area !== 'local') return;
		const items = {};
		for (const [key, change] of Object.entries(changes)) items[key] = change.newValue || 0;
		renderStats(items);
	});

	const menuButton = document.getElementById('menu-button');
	const dropdownMenu = document.getElementById('dropdown-menu');

	function setMenuOpen(open) {
		dropdownMenu.classList.toggle('show', open);
		menuButton.setAttribute('aria-expanded', String(open));
	}

	const infoTooltip = document.querySelector('.info-tooltip');
	const infoButton = document.getElementById('info-button');

	// The examples tooltip also opens on click, for keyboard and touch users
	function setTooltipOpen(open) {
		infoTooltip.classList.toggle('open', open);
		infoButton.setAttribute('aria-expanded', String(open));
	}

	menuButton.addEventListener('click', (e) => {
		e.stopPropagation();
		setTooltipOpen(false);
		setMenuOpen(!dropdownMenu.classList.contains('show'));
	});

	infoButton.addEventListener('click', (e) => {
		e.stopPropagation();
		setMenuOpen(false);
		setTooltipOpen(!infoTooltip.classList.contains('open'));
	});

	document.addEventListener('click', () => {
		setMenuOpen(false);
		setTooltipOpen(false);
	});

	document.addEventListener('keydown', (e) => {
		if (e.key === 'Escape') {
			setMenuOpen(false);
			setTooltipOpen(false);
		}
	});
});
