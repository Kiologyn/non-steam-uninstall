// Path helpers. Windows paths, compared case-insensitively.

/** Start In as Steam stores it ("C:\Games\X\") → C:\Games\X */
export function cleanPath(p: unknown): string {
	if (typeof p !== 'string') return '';
	let s = p.trim().replace(/^"(.*)"$/, '$1').trim().replace(/\//g, '\\');
	s = s.replace(/\\{2,}/g, '\\');
	while (s.length > 3 && s.endsWith('\\')) s = s.slice(0, -1);
	return s;
}

/** The folder of a file path (an exe path may be quoted). */
export function dirOf(p: unknown): string {
	const s = cleanPath(p);
	const i = s.lastIndexOf('\\');
	return i > 0 ? s.slice(0, i) : s;
}

/** child is parent or lies somewhere under it. */
export function isInside(child: string, parent: string): boolean {
	if (!child || !parent) return false;
	const c = child.toLowerCase();
	const p = parent.toLowerCase();
	return c === p || c.startsWith(p + '\\');
}
