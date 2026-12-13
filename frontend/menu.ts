import { findModule, Millennium } from 'millennium';
import { App, isShortcut } from './steam';

// Adds "Remove game and delete its folder" right under Steam's own
// "Remove non-Steam game from your library" in a game's Manage submenu.
// Steam's menu item is found by its React key ("RemoveShortcut"); the game comes
// from the menu component that owns it. The new item is a copy of Steam's item,
// so it looks the same in any theme.

export const LABEL = 'Remove game and delete its folder';
const TAG = '[Non-Steam Uninstall]';

type Fiber = { key?: string | null; tag?: number; stateNode?: any; memoizedProps?: any; return?: Fiber; child?: Fiber; sibling?: Fiber };

function fiberOf(el: Element): Fiber | null {
	for (const k in el) {
		if (k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$')) return (el as any)[k];
	}
	return null;
}

/** The fiber of Steam's "Remove non-Steam game" item (key "RemoveShortcut"). */
function removeShortcutFiber(el: Element): Fiber | null {
	let f = fiberOf(el);
	for (let i = 0; f && i < 20; i++, f = f.return) {
		if (f.key === 'RemoveShortcut') return f;
		if (i > 0 && f.tag === 5 && f.stateNode !== el) break; // left the menu item
	}
	return null;
}

function removeLabelText(): string {
	try {
		const s = (window as any).LocalizationManager?.LocalizeString?.('#GameAction_RemoveShortcut');
		if (s && !s.startsWith('#')) return s;
	} catch {}
	return 'Remove non-Steam game from your library';
}

/** Fiber to look the game up from, if `el` is Steam's "Remove non-Steam game" item. */
function startFiber(el: Element, label: string): Fiber | null {
	return removeShortcutFiber(el) ?? (el.textContent?.trim() === label ? fiberOf(el) : null);
}

/** The games the menu was opened for. */
function targetApps(start: Fiber): App[] {
	let f: Fiber | undefined = start;
	for (let i = 0; f && i < 120; i++, f = f.return) {
		const sn = f.stateNode;
		if (sn && typeof sn.GetTargetApps === 'function') {
			try {
				const apps = sn.GetTargetApps();
				if (Array.isArray(apps) && apps.length) return apps;
			} catch {}
		}
	}
	// Fallback: sibling items of the Manage submenu get { app } or { rgApps }.
	for (let c = start.return?.child; c; c = c.sibling) {
		const p = c.memoizedProps;
		if (p?.rgApps?.length) return p.rgApps;
		if (p?.app?.appid) return [p.app];
	}
	return [];
}

function hideMenu(el: Element) {
	let f = fiberOf(el);
	for (let i = 0; f && i < 40; i++, f = f.return) {
		const inst = f.stateNode?.context?.instance ?? f.memoizedProps?.instance;
		for (const m of ['ForceHide', 'Hide']) {
			if (inst && typeof inst[m] === 'function') {
				try {
					inst[m]();
					return;
				} catch {}
			}
		}
	}
	try {
		el.ownerDocument.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
	} catch {}
}

export function installMenu(onSelect: (app: App) => void) {
	const cloneOf = new WeakMap<Element, Element>(); // Steam's item -> ours
	const anchorOf = new WeakMap<Element, Element>(); // ours -> Steam's item
	const watched = new WeakSet<Document>();
	const logged = new WeakSet<Element>();
	let activeClass: string | null = null;

	try {
		const mod = findModule((m: any) => m && typeof m === 'object' && m.contextMenuItem && m.contextMenuContents && m.active);
		activeClass = mod?.active ?? null;
	} catch {}

	const logOnce = (el: Element, msg: string) => {
		if (logged.has(el)) return;
		logged.add(el);
		console.log(TAG, msg);
	};

	function addStyle(doc: Document) {
		if (doc.getElementById('nsu-style')) return;
		const st = doc.createElement('style');
		st.id = 'nsu-style';
		st.textContent = '.contextMenuItem[data-nsu]{color:#ff8a80}.contextMenuItem[data-nsu]:hover{color:#ffd0cc}';
		(doc.head || doc.documentElement).appendChild(st);
	}

	function makeItem(anchor: Element): HTMLElement {
		const item = anchor.cloneNode(true) as HTMLElement;
		item.removeAttribute('id');
		if (activeClass) item.classList.remove(activeClass);
		item.setAttribute('aria-selected', 'false');
		item.textContent = LABEL;
		item.dataset.nsu = '1';
		item.addEventListener('click', (ev) => {
			ev.preventDefault();
			ev.stopPropagation();
			const f = startFiber(anchor, removeLabelText());
			const apps = f ? targetApps(f) : [];
			hideMenu(anchor);
			if (apps.length === 1 && isShortcut(apps[0])) onSelect(apps[0]);
			else console.warn(TAG, 'could not tell which game this menu is for', apps);
		});
		return item;
	}

	function scan(doc: Document) {
		// Drop our items whose neighbour is gone.
		for (const item of doc.querySelectorAll('.contextMenuItem[data-nsu]')) {
			const a = anchorOf.get(item);
			if (!a || !a.isConnected || a.nextSibling !== item) item.remove();
		}
		const label = removeLabelText();
		for (const el of doc.querySelectorAll('.contextMenuItem:not([data-nsu])')) {
			const existing = cloneOf.get(el);
			if (existing && existing.isConnected && el.nextSibling === existing) continue;

			const f = startFiber(el, label);
			if (!f) {
				if (el.textContent?.trim() === label) logOnce(el, 'found the Remove item by text, but no React fiber on it');
				continue;
			}
			const apps = targetApps(f);
			if (apps.length !== 1 || !isShortcut(apps[0])) {
				// Only for a single non-Steam game.
				logOnce(el, `Remove item found, but target apps = ${apps.length}, shortcut = ${isShortcut(apps[0])}`);
				continue;
			}
			logOnce(el, `adding the item for appid ${apps[0].appid}`);
			addStyle(doc);
			const item = makeItem(el);
			el.parentNode?.insertBefore(item, el.nextSibling);
			cloneOf.set(el, item);
			anchorOf.set(item, el);
		}
	}

	// Menus render into the main window or into Steam's popup windows: watch them all.
	function watch(doc: Document | undefined | null) {
		if (!doc || watched.has(doc)) return;
		watched.add(doc);
		let pending = false;
		const run = () => {
			pending = false;
			try {
				scan(doc);
			} catch (e) {
				console.error(TAG, 'scan failed', e);
			}
		};
		try {
			new MutationObserver(() => {
				if (pending) return;
				pending = true;
				setTimeout(run, 0);
			}).observe(doc.documentElement || doc, { childList: true, subtree: true });
			run();
		} catch (e) {
			console.error(TAG, 'cannot watch a window', e);
		}
	}

	function watchAll() {
		watch(document);
		try {
			const map = (window as any).g_PopupManager?.m_mapPopups;
			if (map?.values) for (const p of map.values()) watch(p?.m_popup?.document ?? p?.window?.document);
		} catch {}
	}

	try {
		Millennium.AddWindowCreateHook?.((ctx: any) => watch(ctx?.m_popup?.document));
	} catch (e) {
		console.error(TAG, 'AddWindowCreateHook failed', e);
	}
	watchAll();
	setInterval(watchAll, 3000);
}
