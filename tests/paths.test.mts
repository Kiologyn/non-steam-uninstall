import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanPath, dirOf, isInside } from '../frontend/paths.ts';

test('Start In is cleaned the way Steam stores it', () => {
	assert.equal(cleanPath('"C:\\Games\\Test Game\\"'), 'C:\\Games\\Test Game');
	assert.equal(cleanPath('  D:/Games//X/  '), 'D:\\Games\\X');
	assert.equal(cleanPath('C:\\'), 'C:\\');
	assert.equal(cleanPath(''), '');
	assert.equal(cleanPath(undefined), '');
});

test('the folder of a quoted exe path', () => {
	assert.equal(dirOf('"C:\\Games\\X\\game.exe"'), 'C:\\Games\\X');
});

test('isInside compares whole folder names, ignoring case', () => {
	assert.equal(isInside('C:\\Games\\X', 'c:\\games'), true);
	assert.equal(isInside('C:\\Games', 'C:\\Games'), true);
	assert.equal(isInside('C:\\GamesOld\\X', 'C:\\Games'), false);
	assert.equal(isInside('', 'C:\\Games'), false);
});
