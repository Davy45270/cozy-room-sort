// « Jouer » de l'éditeur : le niveau voyage dans l'adresse, en JSON encodé utf8 puis base64url. `btoa` seul lève une
// erreur hors Latin-1 (« ✦ » d'un nom de niveau) : on encode donc les octets utf8, des deux côtés.
import { validateLevel, type Level } from '@cozy-room-sort/schemas';

export const PARAM = 'niveau';

export function encodeLevel(level: Level): string {
    const bytes = new TextEncoder().encode(JSON.stringify(level));
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '');
}

/** Niveau lu dans l'adresse, validé comme un niveau du jeu ; `undefined` s'il est absent ou invalide. */
export function decodeLevel(text: string | null): Level | undefined {
    if (!text) return undefined;
    try {
        const binary = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
        const json = new TextDecoder().decode(Uint8Array.from(binary, c => c.charCodeAt(0)));
        const result = validateLevel(JSON.parse(json));
        return result.ok ? result.level : undefined;
    } catch {
        return undefined;
    }
}
