import { ConfirmModal, showModal } from 'millennium';
import type { CSSProperties, ReactNode } from 'react';

// Steam opens these dialogs as separate windows with a fixed, tall default size,
// so each one gets a height that fits its text.

export const DIALOG_WIDTH = 500;

/** Window height for blocks of plain text and monospace paths. */
export function fitHeight(texts: string[], monoTexts: string[] = []): number {
	const lines = (s: string, per: number) => Math.max(1, Math.ceil(s.length / per));
	let h = 70 + 95; // title + buttons and padding
	for (const s of texts) if (s) h += lines(s, 58) * 22 + 4;
	for (const s of monoTexts) h += lines(s, 50) * 20 + 20;
	return Math.round(h);
}

export const mono: CSSProperties = {
	fontFamily: 'Consolas, monospace',
	wordBreak: 'break-all',
	color: '#fff',
	background: 'rgba(0,0,0,.25)',
	padding: '4px 8px',
	borderRadius: 4,
	margin: '6px 0',
};
export const warn: CSSProperties = { color: '#ff8a80' };

/** Steam's main window. */
function parentWindow(): Window {
	const w = window as any;
	try {
		const p = w.g_PopupManager?.GetExistingPopup?.('SP Desktop_uid0');
		return p?.m_popup ?? p?.window ?? window;
	} catch {
		return window;
	}
}

export interface DialogOptions {
	title: string;
	body: ReactNode;
	height: number;
	okText?: string;
	cancelText?: string;
	destructive?: boolean;
	/** Only an OK button. */
	alert?: boolean;
	/** OK disabled, no way to close: for work in progress. */
	busy?: boolean;
}

export interface Dialog {
	/** true when OK was pressed. */
	result: Promise<boolean>;
	close(): void;
}

export function showDialog(o: DialogOptions): Dialog {
	let modal: any = null;
	const close = () => {
		try {
			modal?.Close?.();
		} catch {}
	};
	const result = new Promise<boolean>((resolve) => {
		let done = false;
		const finish = (v: boolean) => {
			if (done) return;
			done = true;
			resolve(v);
			close();
		};
		try {
			modal = showModal(
				<ConfirmModal
					strTitle={o.title}
					strDescription={o.body}
					strOKButtonText={o.okText ?? 'OK'}
					strCancelButtonText={o.cancelText ?? 'Cancel'}
					bDestructiveWarning={!!o.destructive}
					bAlertDialog={!!o.alert}
					bOKDisabled={!!o.busy}
					bHideCloseIcon={!!o.busy}
					bDisableBackgroundDismiss={!!o.busy}
					onOK={() => finish(true)}
					onCancel={() => finish(false)}
				/>,
				parentWindow(),
				{ strTitle: o.title, bNeverPopOut: true, popupWidth: DIALOG_WIDTH, popupHeight: o.height } as any,
			);
		} catch (e) {
			console.error('[Non-Steam Uninstall] showModal failed, using confirm()', e);
			const text = typeof o.body === 'string' ? o.body : o.title;
			if (o.alert) {
				window.alert(text);
				finish(true);
			} else finish(window.confirm(text));
		}
	});
	return { result, close };
}
