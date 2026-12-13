import { cleanPath, dirOf, isInside } from './paths';

// Steam's own stores (globals of the Steam client UI).

export const SHORTCUT_APP_TYPE = 1073741824;

export interface App {
	appid: number;
	display_name?: string;
	app_type?: number;
	BIsShortcut?: () => boolean;
}

const w = window as any;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function isShortcut(app: App | undefined): boolean {
	if (!app) return false;
	if (app.app_type === SHORTCUT_APP_TYPE) return true;
	try {
		return !!app.BIsShortcut?.();
	} catch {
		return false;
	}
}

export interface ShortcutDetails {
	strShortcutStartDir?: string;
	strShortcutExe?: string;
}

/** Target and Start In of a non-Steam game. */
export async function appDetails(appid: number): Promise<ShortcutDetails | null> {
	const store = w.appDetailsStore;
	if (!store) return null;
	try {
		await store.RequestAppDetails?.(appid);
	} catch {}
	for (let i = 0; i < 30; i++) {
		const d = store.GetAppDetails?.(appid);
		if (d && (d.strShortcutStartDir !== undefined || d.strShortcutExe !== undefined)) return d;
		await sleep(100);
	}
	return store.GetAppDetails?.(appid) ?? null;
}

/** Names of the other non-Steam games whose Start In or exe lies in `folder`. */
export async function otherShortcutsIn(folder: string, exceptAppid: number): Promise<string[]> {
	const apps: App[] = (w.appStore?.allApps ?? []).filter((a: App) => isShortcut(a) && a.appid !== exceptAppid);
	const found: string[] = [];
	await Promise.race([
		Promise.all(
			apps.map(async (a) => {
				const d = await appDetails(a.appid);
				if (!d) return;
				if (isInside(cleanPath(d.strShortcutStartDir), folder) || isInside(dirOf(d.strShortcutExe), folder)) {
					found.push(a.display_name?.trim() || String(a.appid));
				}
			}),
		),
		sleep(4000),
	]);
	return found;
}

export function isRunning(appid: number): boolean {
	try {
		return (w.SteamUIStore?.RunningApps ?? []).some((a: App) => a.appid === appid);
	} catch {
		return false;
	}
}

/** The same as Steam's own "Remove non-Steam game from your library". */
export function removeFromLibrary(appid: number) {
	try {
		const overview = w.appStore?.GetAppOverviewByAppID?.(appid);
		for (const c of w.collectionStore?.userCollections ?? []) {
			if (c.bAllowsDragAndDrop && c.apps?.has?.(appid) && overview) c.AsDragDropCollection().RemoveApps([overview]);
		}
	} catch (e) {
		console.warn('[Non-Steam Uninstall] collections cleanup failed', e);
	}
	w.SteamClient.Apps.RemoveShortcut(appid);
}
