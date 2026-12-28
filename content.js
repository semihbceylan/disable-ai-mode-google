/**
 * Optimized removal or relocation of the "AI Mode" tab, AI Overview box and other AI buttons.
 * Running at document_start with storage-awareness and zero-flicker classes.
 */

(function () {
	const TARGET_TEXT = "AI Mode";
	const HIDE_OVERVIEW_CLASS = 'ext-hide-ai-overview';
	const HIDE_TAB_CLASS = 'ext-hide-ai-tab';
	const HIDE_BUTTONS_CLASS = 'ext-hide-ai-buttons';
	const HIDE_SIDEBAR_CLASS = 'ext-hide-ai-sidebar';
	const HIDE_PAA_CLASS = 'ext-hide-paa';
	const AI_MODE_PAGE_CLASS = 'ext-ai-mode-page';

	// "People also ask" answers reuse the AI Overview markup. They only open when clicked and
	// have their own setting, so the AI Overview setting must leave them alone.
	const PAA_SELECTOR = 'div[jscontroller="Da4hkd"]';

	const AI_OVERVIEW_SELECTORS = [
		'div[jsname="GZ6pId"]',
		'div[jsname="ZLxsqf"]',
		'div[data-query-type="SGE"]',
		'div[id^="arc-sge"]'
	].map(selector => `${selector}:not(${PAA_SELECTOR} *)`).join(', ');

	const DEFAULT_SETTINGS = {
		aiOverviewDisabled: true,
		preferWebResults: false,
		mode: 'hide',
		aiButtonsHidden: true,
		aiSidebarHidden: true,
		peopleAlsoAskHidden: false
	};

	let settings = { ...DEFAULT_SETTINGS };
	let tabPositionMarker = null;
	let scheduled = false;
	let redirectingToWeb = false;

	// Running totals shown in the popup, kept on this device only (chrome.storage.local).
	// Each kind is counted at most once per search page, since Google re-renders the
	// same elements many times while a page loads.
	let countedPage = null;
	const countedKinds = new Set();

	function searchPageKey() {
		const params = new URLSearchParams(location.search);
		return [location.pathname, params.get('q'), params.get('udm'), params.get('tbm'), params.get('start')].join('|');
	}

	function countOnce(kind) {
		const page = searchPageKey();
		if (page !== countedPage) {
			countedPage = page;
			countedKinds.clear();
		}
		if (countedKinds.has(kind)) return;
		countedKinds.add(kind);
		try {
			chrome.storage.local.get({ [kind]: 0 }, (items) => {
				chrome.storage.local.set({ [kind]: items[kind] + 1 });
			});
		} catch {
			// The extension was updated or reloaded while this tab was open, so this old
			// copy of the script can't save counts any more. Hiding still works.
		}
	}

	// The AI Mode page itself (udm=50) is left alone so it keeps working if the user opens it
	function isAiModePage() {
		return new URLSearchParams(location.search).get('udm') === '50';
	}

	// Remembers, for this tab only, the search the user switched back to the All tab for
	const ALL_VIEW_KEY = 'extAllViewQuery';

	function isAllView(params) {
		const view = params.get('udm');
		return !params.get('tbm') && (!view || view === '0');
	}

	function keepsAllView(query) {
		try {
			return sessionStorage.getItem(ALL_VIEW_KEY) === query;
		} catch {
			return false;
		}
	}

	// Google's All tab links to a plain search with no view, so without this a click on it
	// would be sent straight back to Web. Clicking All for the current search keeps that
	// search (and its later pages) in All; a new search goes to Web again.
	document.addEventListener('click', (event) => {
		if (!settings.preferWebResults) return;
		const link = event.target?.closest?.('a[href]');
		if (!link) return;
		const target = new URL(link.href, location.href);
		const current = new URLSearchParams(location.search);
		const query = target.searchParams.get('q');
		if (target.hostname !== location.hostname || target.pathname !== '/search' ||
			!query || query !== current.get('q') || isAllView(current) ||
			!isAllView(target.searchParams)) return;
		try {
			sessionStorage.setItem(ALL_VIEW_KEY, query);
		} catch {
			// Storage is blocked for this site, so the All tab goes back to Web as before
		}
	}, true);

	// Experimental: switch only ordinary "All" searches to Google's Web view.
	// Leave explicit views (Images, Videos, AI Mode, etc.) and the homepage alone.
	// This changes the results view, not Google's server-side AI processing.
	function redirectToWebResults() {
		if (!settings.preferWebResults) return false;
		if (redirectingToWeb) return true;
		const url = new URL(location.href);
		const query = url.searchParams.get('q');
		if (url.pathname !== '/search' || !query?.trim() ||
			!isAllView(url.searchParams) || keepsAllView(query)) return false;
		url.searchParams.set('udm', '14');
		redirectingToWeb = true;
		location.replace(url.href);
		return true;
	}

	// Rapid class application to documentElement (available at document_start)
	function applyClasses() {
		const html = document.documentElement;
		html.classList.toggle(HIDE_OVERVIEW_CLASS, settings.aiOverviewDisabled);
		html.classList.toggle(HIDE_TAB_CLASS, settings.mode === 'hide');
		html.classList.toggle(HIDE_BUTTONS_CLASS, settings.aiButtonsHidden);
		html.classList.toggle(HIDE_SIDEBAR_CLASS, settings.aiSidebarHidden);
		html.classList.toggle(HIDE_PAA_CLASS, settings.peopleAlsoAskHidden);
		html.classList.toggle(AI_MODE_PAGE_CLASS, isAiModePage());
	}

	function refreshSettings(callback) {
		chrome.storage.sync.get(DEFAULT_SETTINGS, (items) => {
			settings = items;
			if (redirectToWebResults()) return;
			applyClasses();
			if (callback) callback();
		});
	}

	// Coalesce bursts of DOM mutations into a single pass per frame
	function scheduleProcess() {
		if (scheduled) return;
		scheduled = true;
		requestAnimationFrame(() => {
			scheduled = false;
			processGooglePage();
		});
	}

	// Google sets its own inline display on some wrappers (e.g. display:contents on the
	// results grid wrapper), so remember it and put it back instead of just removing ours
	const savedDisplay = new WeakMap();

	// Never hide anything that holds the actual search results
	function containsResults(el) {
		return !!el.querySelector('#search, #rso, #botstuff');
	}

	function hideElement(el, key) {
		if (containsResults(el)) {
			restoreElement(el, key);
			return;
		}
		if (!el.dataset[key]) {
			savedDisplay.set(el, [el.style.getPropertyValue('display'), el.style.getPropertyPriority('display')]);
		}
		el.style.setProperty('display', 'none', 'important');
		el.dataset[key] = 'true';
	}

	function restoreElement(el, key) {
		if (el.dataset[key]) {
			const [value, priority] = savedDisplay.get(el) || ['', ''];
			if (value) {
				el.style.setProperty('display', value, priority);
			} else {
				el.style.removeProperty('display');
			}
			savedDisplay.delete(el);
			delete el.dataset[key];
		}
	}

	// Restore ONLY elements that were explicitly hidden by our script
	function restoreAll(key) {
		const attr = 'data-' + key.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
		document.querySelectorAll(`[${attr}="true"]`).forEach(el => restoreElement(el, key));
	}

	refreshSettings(scheduleProcess);

	chrome.storage.onChanged.addListener((changes, area) => {
		if (area === 'sync') refreshSettings(scheduleProcess);
	});

	function findAiTab() {
		// The AI Mode tab links to udm=50, which works in every language
		const link = document.querySelector('[role="navigation"] a[href*="udm=50"], .hdtb-mitem a[href*="udm=50"]');
		if (link) {
			return link.closest('div[role="listitem"]') || link.closest('.hdtb-mitem') || link;
		}
		const items = document.querySelectorAll('[role="navigation"] div[role="listitem"], .hdtb-mitem');
		for (const item of items) {
			if (item.textContent.trim() === TARGET_TEXT) return item;
		}
		return null;
	}

	function processAiTab() {
		const aiTab = findAiTab();
		if (!aiTab) return;

		if (settings.mode === 'hide') {
			hideElement(aiTab, 'extHiddenTab');
			if (!isAiModePage()) countOnce('aiTabsHidden');
		} else if (settings.mode === 'relocate') {
			restoreElement(aiTab, 'extHiddenTab');
			const parent = aiTab.parentNode;
			if (parent && parent.lastChild !== aiTab) {
				// Remember the original position so "Show Normally" can restore it
				if (!tabPositionMarker || !tabPositionMarker.isConnected) {
					tabPositionMarker = document.createComment('ext-ai-tab-position');
					parent.insertBefore(tabPositionMarker, aiTab);
				}
				parent.appendChild(aiTab);
				countOnce('aiTabsMoved');
			}
		} else {
			restoreElement(aiTab, 'extHiddenTab');
			if (tabPositionMarker && tabPositionMarker.isConnected) {
				tabPositionMarker.parentNode.insertBefore(aiTab, tabPositionMarker);
				tabPositionMarker.remove();
				tabPositionMarker = null;
			}
		}
	}

	function processAiOverview() {
		if (!settings.aiOverviewDisabled || isAiModePage()) {
			restoreAll('extHidden');
			return;
		}

		const overviews = document.querySelectorAll(AI_OVERVIEW_SELECTORS);

		overviews.forEach(el => {
			// .MjjYud is usually a safe result block container.
			const parent = el.closest('.MjjYud');
			if (parent && !containsResults(parent) && !parent.querySelector(PAA_SELECTOR)) {
				hideElement(parent, 'extHidden');
			} else {
				hideElement(el, 'extHidden');
			}
		});
		if (overviews.length) countOnce('overviewsHidden');

		// Hide the AI Overview's wrapper so no gap is left behind, but keep the
		// "Showing results for" spelling suggestion visible when it shares the wrapper
		const firstDiv = document.querySelector('#rcnt > div');
		if (firstDiv && firstDiv.querySelector(AI_OVERVIEW_SELECTORS) && !firstDiv.querySelector('#search')) {
			if (!firstDiv.querySelector('#fprs')) {
				hideElement(firstDiv, 'extHidden');
			} else {
				restoreElement(firstDiv, 'extHidden');
				for (const child of firstDiv.children) {
					if (child.matches('div') && child.querySelector(AI_OVERVIEW_SELECTORS) &&
						!child.querySelector('#search, #fprs')) {
						hideElement(child, 'extHidden');
					}
				}
			}
		} else if (firstDiv && firstDiv.querySelector('#search')) {
			// Google streams the AI Overview before the results: if an earlier pass hid
			// the wrapper before #search arrived, show it again now that the results are in
			restoreElement(firstDiv, 'extHidden');
		}
	}

	function processAiButtons() {
		if (!settings.aiButtonsHidden || isAiModePage()) {
			restoreAll('extHiddenButton');
			return;
		}

		// "Ask Gemini" tab ("Gemini" is not translated, so this works in every language)
		document.querySelectorAll('[role="navigation"] div[role="listitem"]').forEach(item => {
			const text = item.textContent.trim();
			if (text.length < 40 && /\bGemini\b/.test(text)) {
				hideElement(item, 'extHiddenButton');
			}
		});

		// Fallback for the search bar's AI Mode button if its markup changes
		document.querySelectorAll('form[role="search"] button, form[role="search"] [role="button"]').forEach(btn => {
			// The homepage button becomes the normal search arrow while typing, so an inline
			// "display: none" would hide that too. content.css handles both of its states.
			if (btn.matches('[jsname="Og0Znf"]')) return;
			// innerText skips the <style> Google puts inside the button
			if (btn.innerText.trim() === TARGET_TEXT) {
				hideElement(btn, 'extHiddenButton');
			}
		});
	}

	function processAiSidebar() {
		if (!settings.aiSidebarHidden || isAiModePage() || document.getElementById('hplogo')) {
			restoreAll('extHiddenSidebar');
			return;
		}

		document.querySelectorAll(
			'[data-below-delight], .LZ2xrf, .X1pLC[data-lhsr]:not([data-hp]), .aim-lhs-panel-container'
		).forEach(el => {
			if (!el.querySelector('#searchform, form[role="search"]')) {
				hideElement(el, 'extHiddenSidebar');
			}
		});
	}

	function processGooglePage() {
		if (redirectToWebResults()) return;
		document.documentElement.classList.toggle(AI_MODE_PAGE_CLASS, isAiModePage());
		processAiTab();
		processAiOverview();
		processAiButtons();
		processAiSidebar();
	}

	const observer = new MutationObserver(scheduleProcess);

	observer.observe(document.documentElement, {
		childList: true,
		subtree: true
	});

	document.addEventListener('DOMContentLoaded', scheduleProcess);
	window.addEventListener('load', scheduleProcess);
})();
