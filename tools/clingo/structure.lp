% Structure d'un niveau de Cozy Room Sort tirée par clingo (graine aléatoire), jugée ensuite par regles.lp.
% Constantes : n objets, k catégories, m piles, q cartons, h objets masqués, hmax hauteur de pile.
obj(1..n). categorie(1..k). pile(1..m). carton(1..q).

1 { cat(O,C) : categorie(C) } 1 :- obj(O).
1 { dans(O,P) : pile(P) } 1 :- obj(O).
:- pile(P), not dans(_,P).
:- pile(P), #count { O : dans(O,P) } > hmax.
% Dans une pile, l'objet de plus petit numéro est dessus : il bloque tous ceux du dessous.
blk(O,B) :- dans(O,P), dans(B,P), B < O.

% File de cartons : catégorie et capacité ; deux cartons voisins n'ont jamais la même catégorie.
1 { cartoncat(I,C) : categorie(C) } 1 :- carton(I).
:- cartoncat(I,C), cartoncat(I+1,C).
1 { cap(I,K) : K = 2..4 } 1 :- carton(I).
total(C,S) :- categorie(C), S = #sum { K,I : cartoncat(I,C), cap(I,K) }.
:- total(C,S), not S = #count { O : cat(O,C) }.
:- categorie(C), not cat(_,C).
% Pas une pile d'une seule catégorie : le tri doit se lire.
:- pile(P), #count { O : dans(O,P) } >= 3, #count { C : dans(O,P), cat(O,C) } < 2.

% Places dépliées : la J-ième unité de capacité de la file.
debut(1,1).
debut(I+1,D+K) :- debut(I,D), cap(I,K), carton(I+1).
slot(D+X,C) :- debut(I,D), cap(I,K), cartoncat(I,C), X = 0..K-1.

% Objets masqués : jamais sur le dessus d'une pile (un objet masqué a un bloqueur).
{ masque(O) : obj(O), blk(O,_) } = h.

#show cat/2. #show dans/2. #show cartoncat/2. #show cap/2. #show masque/1.
