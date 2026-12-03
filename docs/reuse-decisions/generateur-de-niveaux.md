# Décision de réutilisation : générateur de niveaux à solution unique

## Besoin

Produire des niveaux de puzzle dont la solution optimale est unique (un seul choix d'objets à garer au tampon pour
faire trois étoiles), à difficulté réglable (coups, passages minimaux par le tampon, objets masqués), déterministes par
graine, puis les faire juger par le moteur du jeu. Offrir un éditeur tactile et « Jouer » sur le niveau retouché.

## Candidats

| Candidat | Licence | Ce qu'il apporte | Limite |
| --- | --- | --- | --- |
| [clingo](https://github.com/potassco/clingo) (ASP) | MIT | règles déclaratives, optimisation, énumération complète des solutions optimales projetées, graine | outil Python hors du build |
| Générateur du dépôt (`packages/generator`) | MIT | piles, pose dans la pièce, solveur BFS/A* | ne prouve pas l'unicité |
| Solveur SAT/SMT généraliste | divers | puissant | encodage des règles à écrire à la main, plus lourd que l'ASP |

## Choix

clingo, lancé par `tools/clingo/niveaux.py` (règles du jeu dans `tools/clingo/regles.lp`, structure dans
`tools/clingo/structure.lp`), hors du jeu : aucune dépendance d'exécution n'est ajoutée. La pose des piles reprend
`placePiles` du générateur du dépôt (`tools/niveau-clingo.ts`). Les niveaux produits sont versionnés
(`content/levels-clingo/*.json`) avec la graine, la version de clingo et son verdict. Le juge reste le moteur du jeu
(`optimalSets` du solveur, `npm run test:levels`). Restriction : un seul carton actif (`activeBoxCount = 1`).

## Tests de qualification

`tests/unit/generator/niveaux-clingo.test.ts` (`npm run test:levels`) : chaque niveau valide, posé sans recouvrement
fautif, et le moteur retrouve l'optimum, l'ensemble garé unique et la trace gagnante de clingo ; trois paliers d'au
moins trois niveaux, strictement croissants ; témoin : un échange d'objets qui casse l'unicité est refusé.
`tests/e2e/editeur-niveaux.spec.ts` : deux objets touchés, « Jouer », la partie démarre sur ce niveau (390×844, au doigt).
