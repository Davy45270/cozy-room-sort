import { createInitialState, legalMoves, snapshotOf, step, type Snapshot } from '@cozy-room-sort/engine';
import type { Level } from '@cozy-room-sort/schemas';
import { stateKey } from './hash.ts';

/**
 * Solutions optimales d'un niveau, vues par le moteur du jeu : le minimum de passages par le tampon (les trois étoiles)
 * et les ensembles distincts d'objets garés au tampon qui l'atteignent. Un niveau « à solution unique » n'en a qu'un :
 * il n'existe qu'un choix d'objets à garer pour faire trois étoiles. Exploration complète (mémoïsée par état normalisé),
 * comptée jusqu'à `limit` ensembles ; `null` si le budget d'états est dépassé (jamais confondu avec « insoluble »).
 */
export interface OptimalSets { optimum: number; sets: readonly (readonly string[])[]; statesExplored: number }

interface Tail { cost: number; sets: string[][] }

export function optimalSets(level: Level, limit = 2, maxStates = 400_000): OptimalSets | null {
    const memo = new Map<string, Tail>();
    let explored = 0;
    const key = (set: readonly string[]): string => [...set].sort().join('|');

    function visit(state: Snapshot): Tail | undefined {
        const k = stateKey(state);
        const known = memo.get(k);
        if (known) return known;
        if (explored >= maxStates) return undefined;
        explored++;
        let best: Tail = state.status === 'won' ? { cost: 0, sets: [[]] } : { cost: Infinity, sets: [] };
        for (const move of legalMoves(level, state)) {
            const transition = step(level, state, move);
            if ('rejected' in transition) continue;
            const tail = visit(transition.snapshot);
            if (tail === undefined) return undefined;
            if (tail.cost === Infinity) continue;
            const parked = transition.events.some(e => e.type === 'OBJECT_BUFFERED');
            const cost = tail.cost + (parked ? 1 : 0);
            if (cost > best.cost) continue;
            const sets = tail.sets.map(set => parked ? [...set, move] : set);
            if (cost < best.cost) best = { cost, sets: [] };
            const seen = new Set(best.sets.map(key));
            for (const set of sets) {
                if (best.sets.length >= limit) break;
                if (!seen.has(key(set))) { best.sets.push(set); seen.add(key(set)); }
            }
        }
        memo.set(k, best);
        return best;
    }

    const root = visit(snapshotOf(createInitialState(level)));
    if (root === undefined) return null;
    return { optimum: root.cost, sets: root.sets.map(set => [...set].sort()), statesExplored: explored };
}
