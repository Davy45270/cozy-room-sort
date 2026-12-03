// Pose dans la pièce un niveau tiré par clingo (tools/clingo/niveaux.py, sur l'entrée standard), le fait juger par le
// moteur du jeu, puis l'écrit dans content/levels-clingo/. Refus (code 1) si le moteur ne confirme pas ce que dit clingo :
// même minimum de passages par le tampon, un seul ensemble d'objets garés, trace qui gagne.
import { readFileSync, writeFileSync } from 'node:fs';
import enginePackage from '../packages/engine/package.json' with { type: 'json' };
import { placePiles, type PileItem } from '../packages/generator/src/piles.ts';
import { seededRandom } from '../packages/generator/src/random.ts';
import { SCHEMA_VERSION, validateLevel, type Level } from '@cozy-room-sort/schemas';
import { roomGeometryError } from '@cozy-room-sort/schemas/room-geometry';
import { optimalSets, replayTrace } from '@cozy-room-sort/solver';
import { boundsOf } from '../content/assets/object-bounds.ts';

export interface ClingoMeta {
    version: string; palier: number; graine: number; optimum: number; ensemblesOptimaux: number;
    enumerationComplete: boolean; gares: string[]; trace: string[];
}
type Item = PileItem & { hidden: boolean };
interface Draft extends Omit<Level, 'schemaVersion' | 'rulesVersion' | 'objects' | 'scoring' | 'meta'> {
    piles: Item[][]; clingo: ClingoMeta;
}

export function buildLevel(draft: Draft): Level {
    const { piles, clingo, ...rest } = draft;
    const blocked = piles.map(pile => pile.map((item, depth) => ({ ...item, blockedBy: pile.slice(0, depth).map(({ id }) => id) })));
    const count = piles.reduce((n, pile) => n + pile.length, 0);
    const hidden = new Set(piles.flat().filter(item => item.hidden).map(item => item.id));
    const placed = placePiles(blocked.map(pile => pile.map(({ hidden: _h, ...item }) => item)), count, draft.theme, seededRandom(draft.seed));
    const objects = placed.map(object => hidden.has(object.id) ? { ...object, hidden: true } : object);
    return {
        schemaVersion: SCHEMA_VERSION, rulesVersion: '2', ...rest, objects,
        scoring: { threeStarsMaxBuffered: clingo.optimum, twoStarsMaxBuffered: clingo.optimum + 2 },
        meta: { solution: clingo.trace, engineVersion: enginePackage.version, clingo }
    } as Level;
}

/** Verdict du moteur sur un niveau clingo : `undefined` si tout concorde, sinon le motif. */
export function engineDisagreement(level: Level): string | undefined {
    const clingo = (level.meta as { clingo?: ClingoMeta } | undefined)?.clingo;
    if (!clingo) return 'meta.clingo absent';
    if (level.rules.activeBoxCount !== 1) return 'regles.lp suppose un seul carton actif';
    const sets = optimalSets(level);
    if (!sets) return 'non vérifié (budget du moteur dépassé)';
    if (sets.optimum !== clingo.optimum) return `optimum : moteur ${sets.optimum}, clingo ${clingo.optimum}`;
    if (sets.sets.length !== 1) return `${sets.sets.length} ensembles optimaux pour le moteur (unicité attendue)`;
    if (sets.sets[0]!.join('|') !== [...clingo.gares].sort().join('|')) return 'ensemble garé différent de celui de clingo';
    if (replayTrace(level, clingo.trace) !== 'won') return 'la trace de clingo ne gagne pas dans le moteur';
    return undefined;
}

function main(): void {
    const level = buildLevel(JSON.parse(readFileSync(0, 'utf8')) as Draft);
    const validated = validateLevel(level);
    if (!validated.ok) { console.log(validated.errors.map(e => `${e.path} : ${e.message}`).join(' ; ')); process.exit(1); }
    const geometry = roomGeometryError(level, boundsOf);
    if (geometry) { console.log(geometry); process.exit(1); }
    const problem = engineDisagreement(level);
    if (problem) { console.log(problem); process.exit(1); }
    const path = `content/levels-clingo/${level.id}.json`;
    writeFileSync(path, `${JSON.stringify(level, null, 2)}\n`);
    console.log(`${path} (${level.objects.length} objets)`);
}

if (import.meta.main) main();
