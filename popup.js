document.addEventListener('DOMContentLoaded', () => {
	const modeRadios = document.getElementsByName('ai-mode');
	const toggles = {
		aiOverviewDisabled: document.getElementById('ai-overview-toggle'),
		aiButtonsHidden: document.getElementById('ai-buttons-toggle'),
		peopleAlsoAskHidden: document.getElementById('paa-toggle')
	};

	chrome.storage.sync.get({
		aiOverviewDisabled: true,
		mode: 'hide',
		aiButtonsHidden: true,
		peopleAlsoAskHidden: false
	}, (items) => {
		for (const [key, toggle] of Object.entries(toggles)) {
			toggle.checked = items[key];
		}
		const selectedRadio = Array.from(modeRadios).find(r => r.value === items.mode);
		if (selectedRadio) selectedRadio.checked = true;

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
		});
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
