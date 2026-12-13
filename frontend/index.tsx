import { definePlugin } from 'millennium';
import { installMenu, LABEL } from './menu';
import { uninstall } from './uninstall';

const PluginIcon = () => (
	<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
		<path d="M3 6h18" />
		<path d="M8 6V4h8v2" />
		<path d="M6 6l1 14h10l1-14" />
		<path d="M10 11v6M14 11v6" />
	</svg>
);

const About = () => (
	<div style={{ lineHeight: 1.5 }}>
		<p>
			Right-click a non-Steam game, open <b>Manage</b> and choose <b>{LABEL}</b>.
		</p>
		<p>
			The game's <b>Start In</b> folder is deleted with everything inside it, permanently, without the Recycle Bin, and the game is removed from the library. You are asked
			first and see the exact folder.
		</p>
		<p>Drive roots, Windows, Program Files, your user folder and Steam's own folders are never deleted.</p>
	</div>
);

export default definePlugin(() => {
	try {
		installMenu(uninstall);
		console.log('[Non-Steam Uninstall] loaded');
	} catch (e) {
		console.error('[Non-Steam Uninstall] menu not installed', e);
	}
	return { icon: <PluginIcon />, content: <About /> };
});
