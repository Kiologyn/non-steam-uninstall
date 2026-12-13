import { fitHeight, mono, showDialog, warn } from './dialogs';
import { cleanPath } from './paths';
import { App, appDetails, isRunning, otherShortcutsIn, removeFromLibrary } from './steam';

// Lua returns JSON strings; Millennium may hand them over already parsed.
interface FolderInfo {
	ok: boolean;
	error?: string;
	path: string;
	exists?: boolean;
	is_dir?: boolean;
	blocked?: boolean;
	reason?: string;
	deleted?: boolean;
	missing?: boolean;
	partial?: boolean;
}

function parse(res: unknown): FolderInfo {
	if (typeof res === 'string') {
		try {
			return JSON.parse(res);
		} catch {
			return { ok: false, error: res, path: '' };
		}
	}
	return (res as FolderInfo) ?? { ok: false, error: 'No answer from the plugin backend.', path: '' };
}

const inspectFolder = async (path: string) => parse(await backend.inspect_folder(path));
const deleteFolder = async (path: string) => parse(await backend.delete_folder(path));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const alert = (title: string, text: string) => showDialog({ title, body: text, alert: true, height: fitHeight([text]) }).result;

/** Asks, then deletes the game's Start In folder and removes the game from the library. */
export async function uninstall(app: App) {
	const appid = app.appid;
	const name = app.display_name?.trim() || String(appid);
	try {
		if (isRunning(appid)) {
			await alert('Game is running', `Close "${name}" first, then try again.`);
			return;
		}

		const folder = cleanPath((await appDetails(appid))?.strShortcutStartDir);
		if (!folder) {
			await alert('No Start In folder', `"${name}" has an empty Start In field, so there is nothing to delete. Nothing was changed.`);
			return;
		}

		const info = await inspectFolder(folder);
		if (!info.ok) throw new Error(info.error || 'Could not check the folder.');

		if (info.blocked) {
			const reason = `Reason: ${info.reason}`;
			const tail = "Nothing was changed. Fix Start In in the game's Properties, or use Steam's own Remove.";
			await showDialog({
				title: 'Folder not allowed',
				body: (
					<div>
						<div>This folder will not be deleted:</div>
						<div style={mono}>{info.path}</div>
						<div style={warn}>{reason}</div>
						<div>{tail}</div>
					</div>
				),
				alert: true,
				height: fitHeight(['This folder will not be deleted:', reason, tail], [info.path]),
			}).result;
			return;
		}

		if (!info.exists || !info.is_dir) {
			const head = `The Start In folder of "${name}" does not exist:`;
			const ask = 'Remove the game from the library only?';
			const ok = await showDialog({
				title: 'Folder not found',
				body: (
					<div>
						<div>{head}</div>
						<div style={mono}>{info.path}</div>
						<div>{ask}</div>
					</div>
				),
				okText: 'Remove from library',
				destructive: true,
				height: fitHeight([head, ask], [info.path]),
			}).result;
			if (ok) removeFromLibrary(appid);
			return;
		}

		const others = await otherShortcutsIn(info.path, appid);
		const head = `"${name}" will be removed from your library and this folder will be deleted with everything inside it:`;
		const permanent = 'Permanently, without the Recycle Bin. This cannot be undone.';
		const shared = others.length ? `This folder also contains other non-Steam games: ${others.join(', ')}. Their files will be deleted too.` : '';

		const ok = await showDialog({
			title: 'Remove game and delete its folder',
			body: (
				<div>
					<div>{head}</div>
					<div style={mono}>{info.path}</div>
					<div style={warn}>{permanent}</div>
					{shared && <div style={{ ...warn, marginTop: 8 }}>{shared}</div>}
				</div>
			),
			okText: 'Delete',
			destructive: true,
			height: fitHeight([head, permanent, shared], [info.path]),
		}).result;
		if (!ok) return;

		const progress = showDialog({
			title: 'Deleting…',
			body: (
				<div>
					Deleting <div style={mono}>{info.path}</div>
				</div>
			),
			okText: 'Deleting…',
			alert: true,
			busy: true,
			height: fitHeight(['Deleting'], [info.path]),
		});

		let res: FolderInfo;
		try {
			res = await deleteFolder(info.path);
		} catch (e) {
			// The call may give up before a long delete is done: check what is left.
			await sleep(500);
			const again = await inspectFolder(info.path);
			res = again.ok && !again.exists ? { ok: true, deleted: true, path: info.path } : { ok: false, error: String((e as Error)?.message ?? e), path: info.path };
		} finally {
			progress.close();
		}

		if (res.ok) {
			removeFromLibrary(appid);
			console.log('[Non-Steam Uninstall] removed', appid, 'and deleted', info.path);
			return;
		}

		const error = res.error || 'Unknown error';
		const tail = res.partial
			? 'Some files were deleted, some were not (in use or no access?). The game was kept in the library so you can try again.'
			: 'Nothing was removed from the library.';
		await showDialog({
			title: res.partial ? 'Folder not fully deleted' : 'Could not delete the folder',
			body: (
				<div>
					<div style={mono}>{info.path}</div>
					<div style={warn}>{error}</div>
					<div>{tail}</div>
				</div>
			),
			alert: true,
			height: fitHeight([error, tail], [info.path]),
		}).result;
	} catch (e) {
		console.error('[Non-Steam Uninstall]', e);
		await alert('Non-Steam Uninstall: error', String((e as Error)?.message ?? e));
	}
}
