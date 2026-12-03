#!/usr/bin/env python3
"""Niveaux de Cozy Room Sort générés par clingo (ASP, MIT, potassco/clingo) : solution optimale unique, difficulté réglable.

usage : python3 tools/clingo/niveaux.py [--paliers 1 2 3] [--par-palier 3]
        (module Python `clingo` requis : pip install clingo ; il n'entre pas dans le build du jeu)

1. structure.lp tire, pour une graine, la structure d'un niveau : piles d'objets, catégories, file de cartons,
   objets masqués. Les paramètres viennent du palier (PALIERS).
2. regles.lp encode les règles du jeu (accessibilité, rangement direct, tampon et vidage en cascade, refus quand le
   tampon est plein). clingo cherche le minimum de passages par le tampon (les trois étoiles), puis énumère toutes
   les solutions optimales, projetées sur l'ensemble des objets garés au tampon.
3. Un niveau est retenu si cet ensemble est UNIQUE (un seul choix d'objets à garer pour faire trois étoiles) et si
   le minimum vaut l'objectif du palier. Sinon, graine suivante.
4. tools/niveau-clingo.ts pose les piles dans la pièce et écrit le niveau ; le moteur du jeu le rejuge
   (npm run test:levels) : c'est lui le juge final de l'unicité, pas ce script.

Difficulté réglable : nombre de coups (objets), passages minimaux par le tampon (longueur de la partie optimale en
coût), objets masqués (moins d'indices visibles). Déterministe : même palier et même graine, même niveau.
"""
import argparse
import json
import pathlib
import random
import subprocess
import sys

import clingo

ICI = pathlib.Path(__file__).resolve().parent
RACINE = ICI.parents[1]
SORTIE = RACINE / "content/levels-clingo"
THEME = "salon"
# palier : (difficulté du schéma, objets, catégories, piles, cartons, masqués, hauteur max, tampon, passages visés)
PALIERS = {
    1: dict(difficulte="easy", n=12, k=3, m=4, q=4, h=1, hmax=4, tampon=5, optimum=1, nom="Premier rangement"),
    2: dict(difficulte="medium", n=16, k=4, m=5, q=6, h=3, hmax=4, tampon=4, optimum=2, nom="Le tri serré"),
    3: dict(difficulte="medium", n=20, k=5, m=6, q=7, h=5, hmax=4, tampon=4, optimum=3, nom="Le casse-tête du salon"),
}
NOMS = ["✦ un", "✦ deux", "✦ trois", "✦ quatre", "✦ cinq"]


def modele(programme, faits, options):
    ctl = clingo.Control(options)
    ctl.add("base", [], programme + faits)
    ctl.ground([("base", [])])
    return ctl


def structure(p, graine):
    """Une structure tirée par clingo : graine = --seed, décisions aléatoires (--rand-freq=1, --sign-def=rnd)."""
    consts = [f"-c n={p['n']}", f"-c k={p['k']}", f"-c m={p['m']}", f"-c q={p['q']}", f"-c h={p['h']}", f"-c hmax={p['hmax']}"]
    opts = [a for c in consts for a in c.split(" ", 1)] + ["1", f"--seed={graine}", "--rand-freq=1", "--sign-def=rnd"]
    ctl = modele((ICI / "structure.lp").read_text(), "", opts)
    atomes = []
    with ctl.solve(yield_=True) as h:
        for m in h:
            atomes = [(s.name, [a.number for a in s.arguments]) for s in m.symbols(shown=True)]
            break
    if not atomes:
        return None
    s = {"cat": {}, "dans": {}, "cartons": {}, "cap": {}, "masques": []}
    for nom, a in atomes:
        if nom == "cat": s["cat"][a[0]] = a[1]
        elif nom == "dans": s["dans"][a[0]] = a[1]
        elif nom == "cartoncat": s["cartons"][a[0]] = a[1]
        elif nom == "cap": s["cap"][a[0]] = a[1]
        elif nom == "masque": s["masques"].append(a[0])
    return s


def faits(p, s):
    f = [f"obj({o}). cat({o},{c})." for o, c in s["cat"].items()]
    f += [f"blk({o},{b})." for o in s["dans"] for b in s["dans"] if b < o and s["dans"][b] == s["dans"][o]]
    j = 1
    for i in sorted(s["cartons"]):
        for _ in range(s["cap"][i]):
            f.append(f"slot({j},{s['cartons'][i]}).")
            j += 1
    f.append(f"buf({p['tampon']}).")
    return "\n".join(f)


def juger(p, s):
    """clingo : optimum de passages au tampon, et ensembles optimaux distincts d'objets garés (énumération complète)."""
    ctl = modele((ICI / "regles.lp").read_text(), faits(p, s), ["0", "--opt-mode=optN", "--project"])
    ensembles, optimum, trace = set(), None, None
    with ctl.solve(yield_=True) as h:
        for m in h:
            if not m.optimality_proven:
                continue
            gares = frozenset(a.arguments[0].number for a in m.symbols(shown=True) if a.name == "buffered")
            sel = sorted((a.arguments[1].number, a.arguments[0].number) for a in m.symbols(shown=True) if a.name == "sel")
            optimum = m.cost[0] if m.cost else 0
            ensembles.add(gares)
            trace = trace or [o for _, o in sel]
        epuise = h.get().exhausted
    return {"optimum": optimum, "ensembles": len(ensembles), "epuise": epuise, "trace": trace,
            "gares": sorted(next(iter(ensembles))) if len(ensembles) == 1 else None}


def niveau(palier, rang, p, s, verdict, graine):
    """Niveau sans positions (tools/niveau-clingo.ts les pose) : catégories et objets du salon tirés par la graine."""
    theme = json.loads((RACINE / f"content/themes/{THEME}.json").read_text())
    rnd = random.Random(graine)
    categories = rnd.sample([c for c in theme["categories"] if not c.get("expertSeulement")], p["k"])
    ident = lambda o: f"objet-{o}"
    piles = {}
    for o in sorted(s["dans"]):
        piles.setdefault(s["dans"][o], []).append(o)
    return {
        "id": f"clingo-{palier}-{rang}", "name": f"{p['nom']} {NOMS[rang - 1]}", "theme": THEME,
        "difficulty": p["difficulte"], "seed": graine,
        "rules": {"bufferCapacity": p["tampon"], "activeBoxCount": 1, "allowUndo": True, "allowHints": True,
                  "timeLimitSeconds": None},
        "categories": [{"id": c["id"], "label": c["label"]} for c in categories],
        "boxes": [{"id": f"carton-{i}", "category": categories[s["cartons"][i] - 1]["id"], "capacity": s["cap"][i]}
                  for i in sorted(s["cartons"])],
        "piles": [[{"id": ident(o), "category": categories[s["cat"][o] - 1]["id"],
                    "asset": rnd.choice(categories[s["cat"][o] - 1]["objets"]), "hidden": o in s["masques"]}
                   for o in piles[k]] for k in sorted(piles)],
        "clingo": {"version": clingo.__version__, "palier": palier, "graine": graine, "optimum": verdict["optimum"],
                   "ensemblesOptimaux": verdict["ensembles"], "enumerationComplete": verdict["epuise"],
                   "gares": [ident(o) for o in verdict["gares"]], "trace": [ident(o) for o in verdict["trace"]]},
    }


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--paliers", type=int, nargs="+", default=sorted(PALIERS))
    a.add_argument("--par-palier", type=int, default=3)
    a.add_argument("--essais", type=int, default=4000)
    args = a.parse_args()
    SORTIE.mkdir(parents=True, exist_ok=True)
    for palier in args.paliers:
        p, rang, graine = PALIERS[palier], 0, palier * 100_000
        while rang < args.par_palier:
            graine += 1
            if graine > palier * 100_000 + args.essais:
                sys.exit(f"palier {palier} : {rang} niveau(x) seulement après {args.essais} graines")
            s = structure(p, graine)
            if not s:
                continue
            v = juger(p, s)
            if not v["epuise"] or v["ensembles"] != 1 or v["optimum"] != p["optimum"]:
                continue
            rang += 1
            brut = niveau(palier, rang, p, s, v, graine)
            r = subprocess.run(["node", "tools/niveau-clingo.ts"], input=json.dumps(brut, ensure_ascii=False),
                               cwd=RACINE, capture_output=True, text=True)
            if r.returncode:
                print(f"  graine {graine} rejetée par le moteur ou la pièce : {r.stdout.strip() or r.stderr.strip()[-300:]}")
                rang -= 1
                continue
            print(f"palier {palier} n°{rang} : graine {graine}, optimum {v['optimum']}, 1 ensemble optimal — {r.stdout.strip()}")


if __name__ == "__main__":
    main()
