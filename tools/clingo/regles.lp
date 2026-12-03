% Règles de Cozy Room Sort en ASP (clingo), pour un niveau à un seul carton actif (rules.activeBoxCount = 1).
% Faits attendus : obj(O). cat(O,C). blk(O,B) (B doit avoir quitté la pièce avant O). slot(J,C) : J-ième place de
% la file des cartons (cartons dépliés dans l'ordre, une place par unité de capacité). buf(B) : capacité du tampon.
% Un modèle = un ordre de sélection gagnant ; buffered(O) = l'objet O passe par le tampon.
n(N) :- N = #count { O : obj(O) }.
t(1..N) :- n(N).
t0(0..N) :- n(N).

1 { sel(O,T) : obj(O) } 1 :- t(T).
1 { sel(O,T) : t(T) } 1 :- obj(O).
% Accessibilité (R-001) : tous les bloqueurs sont sortis avant.
:- sel(O,T), blk(O,B), sel(B,T2), T2 > T.

% Objets sélectionnés par catégorie après T coups, places de catégorie C parmi les J premières.
categorie(C) :- cat(_,C).
pris(C,T,K) :- categorie(C), t0(T), K = #count { O : sel(O,T2), cat(O,C), T2 <= T }.
places(C,J,K) :- categorie(C), t0(J), K = #count { J2 : slot(J2,C), J2 <= J }.
% Les J premières places sont remplies après T coups ssi chaque catégorie en a assez (vidage en cascade, R-005).
manque(J,T) :- places(C,J,S), pris(C,T,K), S > K.
rempli(J,T) :- t0(J), t0(T), not manque(J,T).
p(T,P) :- t0(T), P = #max { J : rempli(J,T) }.

% Rangement direct si la catégorie est celle de la place courante, sinon le tampon ; refusé s'il est plein (R-006).
buffered(O) :- sel(O,T), cat(O,C), p(T-1,P), not slot(P+1,C).
:- sel(O,T), buffered(O), p(T-1,P), buf(B), T-1-P >= B.

% Étoiles : le moins de passages par le tampon.
#minimize { 1,O : buffered(O) }.
#show buffered/1.
#project buffered/1.
#show sel/2.
