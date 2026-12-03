// Étape CI « niveaux » (npm run test:levels) : chaque niveau tiré par clingo est rejugé par le moteur du jeu.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateLevel, type Level } from '@cozy-room-sort/schemas';
import { roomGeometryError } from '@cozy-room-sort/schemas/room-geometry';
import { boundsOf } from '../../../content/assets/object-bounds.ts';
import { engineDisagreement, type ClingoMeta } from '../../../tools/niveau-clingo.ts';

const folder = 'content/levels-clingo';
const levels: Level[] = readdirSync(folder).filter(f => f.endsWith('.json')).sort()
    .map(f => JSON.parse(readFileSync(join(folder, f), 'utf8')) as Level);
const clingo = (level: Level): ClingoMeta => (level.meta as { clingo: ClingoMeta }).clingo;

describe('niveaux générés par clingo', () => {
    it.each(levels.map(level => [level.id, level] as const))('%s : valide, posé, et le moteur confirme clingo', (_id, level) => {
        const validated = validateLevel(level);
        expect(validated.ok ? [] : validated.errors).toEqual([]);
        expect(roomGeometryError(level, boundsOf)).toBeUndefined();
        const meta = clingo(level);
        expect(meta.ensemblesOptimaux).toBe(1);
        expect(meta.enumerationComplete).toBe(true);
        expect(meta.version).toMatch(/^\d+\.\d+\.\d+$/u);
        expect(engineDisagreement(level)).toBeUndefined();
        expect(level.scoring.threeStarsMaxBuffered).toBe(meta.optimum);
    });

    it('au moins 3 niveaux par palier, sur 3 paliers, à difficulté croissante', () => {
        const paliers = new Map<number, Level[]>();
        for (const level of levels) paliers.set(clingo(level).palier, [...paliers.get(clingo(level).palier) ?? [], level]);
        const ordre = [...paliers.keys()].sort((a, b) => a - b);
        expect(ordre.length).toBeGreaterThanOrEqual(3);
        for (const p of ordre) expect(paliers.get(p)!.length).toBeGreaterThanOrEqual(3);
        const mesure = (p: number, f: (l: Level) => number): number[] => paliers.get(p)!.map(f);
        for (const [a, b] of ordre.slice(1).map((p, i) => [ordre[i]!, p] as const)) {
            // Passages minimaux au tampon, coups (objets) et objets masqués : strictement plus au palier suivant.
            for (const f of [(l: Level) => clingo(l).optimum, (l: Level) => l.objects.length, (l: Level) => l.objects.filter(o => o.hidden).length]) {
                expect(Math.min(...mesure(b, f))).toBeGreaterThan(Math.max(...mesure(a, f)));
            }
        }
    });

    it('témoin : un échange d\'objets qui casse l\'unicité est refusé par le moteur', () => {
        const level = levels[0]!;
        const refus: string[] = [];
        for (const [i, a] of level.objects.entries()) for (const b of level.objects.slice(i + 1)) {
            if (a.category === b.category) continue;
            const objects = level.objects.map(o => o.id === a.id ? { ...o, category: b.category, asset: b.asset }
                : o.id === b.id ? { ...o, category: a.category, asset: a.asset } : o);
            const motif = engineDisagreement({ ...level, objects });
            if (motif) refus.push(motif);
        }
        expect(refus.length).toBeGreaterThan(0);
    });
});
