// « Jouer » de l'éditeur : un niveau au nom hors Latin-1 fait l'aller-retour par l'adresse sans perte.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { Level } from '@cozy-room-sort/schemas';
import { decodeLevel, encodeLevel } from '../../../apps/web/src/niveau-url.ts';

const level = JSON.parse(readFileSync('content/levels-clingo/clingo-1-1.json', 'utf8')) as Level;

it('aller-retour utf8 base64url d\'un niveau nommé « ✦ »', () => {
    const named = { ...level, name: 'Premier rangement ✦ un (retouché)' };
    const text = encodeLevel(named);
    expect(text).toMatch(/^[\w-]+$/u);
    expect(decodeLevel(text)).toEqual(named);
});

it('une adresse illisible ou un niveau invalide ne lancent rien', () => {
    expect(decodeLevel(null)).toBeUndefined();
    expect(decodeLevel('%%%')).toBeUndefined();
    expect(decodeLevel(encodeLevel({ ...level, boxes: [] }))).toBeUndefined();
});
