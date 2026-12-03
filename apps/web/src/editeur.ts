// Éditeur tactile des niveaux générés par clingo (content/levels-clingo) : toucher un objet puis un autre les échange
// (catégorie et dessin ; places et recouvrements restent). Le moteur du jeu rejuge le niveau à chaque échange, puis
// « Jouer » lance la partie sur ce niveau (niveau-url.ts).
import type { Level, LevelObject } from '@cozy-room-sort/schemas';
import { optimalSets } from '@cozy-room-sort/solver';
import { labelOf, objectName, pictoOf } from './content.ts';
import { atlasImage, h } from './dom.ts';
import { encodeLevel, PARAM } from './niveau-url.ts';
import { applyTheme, themeStylesheet } from './theme/apply.ts';
import './styles.css';
import './editeur.css';

const modules = import.meta.glob<Level>('../../../content/levels-clingo/*.json', { eager: true, import: 'default' });
const GENERES: readonly Level[] = Object.keys(modules).sort().map(k => modules[k]!);
const PALIERS = ['', 'facile', 'moyen', 'difficile'];

/** Niveau sans ses métadonnées de génération : après un échange, la trace et le verdict de clingo ne valent plus. */
function jouable(level: Level): Level {
    const { meta: _meta, ...rest } = level;
    return structuredClone(rest);
}

/** Piles de la pièce : l'objet du dessus d'abord (aucun bloqueur dans la pile), dans l'ordre du niveau. */
function piles(level: Level): LevelObject[][] {
    const result: LevelObject[][] = [];
    for (const object of level.objects) {
        if (object.blockedBy.length === 0) { result.push([object]); continue; }
        const pile = result.find(p => p.some(o => o.id === object.blockedBy.at(-1)));
        (pile ?? (result[result.length] = [])).push(object);
    }
    return result.map(p => [...p].sort((a, b) => a.blockedBy.length - b.blockedBy.length));
}

function verdict(level: Level): { texte: string; unique: boolean } {
    const sets = optimalSets(level, 2, 150_000);
    if (!sets) return { texte: 'Trop long à vérifier', unique: false };
    if (sets.optimum === Infinity) return { texte: 'Insoluble : aucune partie ne range tout', unique: false };
    const n = sets.optimum;
    const etoiles = `3 étoiles en ${n} passage${n > 1 ? 's' : ''} au tampon`;
    return sets.sets.length === 1 ? { texte: `Solution unique · ${etoiles}`, unique: true }
        : { texte: `Plusieurs solutions optimales · ${etoiles}`, unique: false };
}

function demarrer(): void {
    const style = document.createElement('style');
    style.textContent = themeStylesheet();
    document.head.prepend(style);
    applyTheme('auto');
    const root = document.getElementById('app') as HTMLElement;
    const test = new URLSearchParams(location.search).get('test') === '1';

    let origine = GENERES[0]!;
    let niveau = jouable(origine);
    let retouche = false;
    let choisi: string | undefined;

    const choix = h('select', { id: 'niveau', 'aria-label': 'Niveau généré' },
        ...GENERES.map(l => {
            const palier = (l.meta as { clingo?: { palier?: number } } | undefined)?.clingo?.palier ?? 0;
            return h('option', { value: l.id, text: `${l.name} — ${PALIERS[palier] ?? ''}` });
        }));
    const etat = h('p', { id: 'verdict', role: 'status', 'aria-live': 'polite' });
    const grille = h('section', { class: 'editeur-piles', 'aria-label': 'Piles de la pièce' });
    const file = h('div', { class: 'editeur-file', 'aria-label': 'File des cartons' });
    const jouer = h('button', { id: 'jouer', class: 'button editeur-jouer', type: 'button', text: 'Jouer' });
    const retablir = h('button', { id: 'retablir', class: 'button', type: 'button', text: 'Rétablir' });

    const dessiner = (): void => {
        const ps = piles(niveau);
        grille.style.setProperty('--piles', String(ps.length));
        grille.style.setProperty('--hauteur', String(Math.max(...ps.map(p => p.length))));
        grille.replaceChildren(...ps.map((pile, i) => h('div', { class: 'editeur-pile', role: 'group', 'aria-label': `Pile ${i + 1}` },
            ...pile.map(o => {
                const nom = `${objectName(o.asset)}, ${labelOf(niveau, o.category)}${o.hidden ? ', masqué en jeu' : ''}`;
                return h('button', {
                    type: 'button', class: 'editeur-objet', 'data-objet': o.id, 'data-categorie': o.category,
                    'aria-pressed': String(choisi === o.id), 'aria-label': nom,
                    onclick: () => { toucher(o.id); }
                }, atlasImage(o.asset, '', 'editeur-dessin'), atlasImage(pictoOf(niveau, o.category), '', 'editeur-picto'),
                o.hidden ? h('span', { class: 'editeur-masque', text: 'masqué' }) : null);
            }))));
        file.replaceChildren(h('span', { class: 'editeur-legende', text: `Tampon ${niveau.rules.bufferCapacity} · cartons :` }),
            ...niveau.boxes.map(b => h('span', { class: 'editeur-carton', title: labelOf(niveau, b.category) },
                atlasImage(pictoOf(niveau, b.category), labelOf(niveau, b.category), 'editeur-picto-carton'),
                h('span', { text: String(b.capacity) }))));
        const v = verdict(niveau);
        etat.textContent = v.texte;
        etat.dataset['unique'] = String(v.unique);
        retablir.disabled = !retouche;
    };

    const toucher = (id: string): void => {
        if (choisi === undefined || choisi === id) { choisi = choisi === id ? undefined : id; dessiner(); return; }
        const a = niveau.objects.find(o => o.id === choisi)!;
        const b = niveau.objects.find(o => o.id === id)!;
        [a.category, b.category] = [b.category, a.category];
        [a.asset, b.asset] = [b.asset, a.asset];
        choisi = undefined;
        retouche = true;
        dessiner();
    };

    choix.addEventListener('change', () => {
        origine = GENERES.find(l => l.id === choix.value) ?? origine;
        niveau = jouable(origine);
        retouche = false;
        choisi = undefined;
        dessiner();
    });
    retablir.addEventListener('click', () => { niveau = jouable(origine); retouche = false; choisi = undefined; dessiner(); });
    jouer.addEventListener('click', () => {
        const partie = retouche ? { ...niveau, name: `${niveau.name} (retouché)` } : niveau;
        const params = new URLSearchParams({ [PARAM]: encodeLevel(partie) });
        if (test) params.set('test', '1');
        location.assign(`./index.html?${params.toString()}`);
    });

    root.replaceChildren(h('main', { class: 'editeur' },
        h('header', { class: 'editeur-barre' }, h('h1', { class: 'sr-only', text: 'Éditeur de niveaux' }), choix, etat),
        grille,
        h('footer', { class: 'editeur-pied' }, file, h('div', { class: 'editeur-actions' }, retablir, jouer))));
    dessiner();
    if (test) window.__EDITEUR__ = { niveau: () => niveau, verdict: () => etat.textContent };
}

declare global { interface Window { __EDITEUR__?: { niveau(): Level; verdict(): string } } }

demarrer();
