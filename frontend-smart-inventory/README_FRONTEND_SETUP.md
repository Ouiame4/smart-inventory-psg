# Frontend Smart Inventory PSG

Frontend Next.js centré sur les besoins métier réels de la plateforme :
- qualification produits (Best Sellers, Dormants, Slow Moving)
- approvisionnement et dates d'achat
- notifications de rupture et best sellers critiques
- cross-selling, bundles IA et produits à ne pas vendre seuls
- inflation achat et remises suggérées
- pilotage du run ETL

## Routes
- `/` : vue d'ensemble
- `/catalogue` : catalogue produits
- `/approvisionnement` : ruptures, best sellers critiques, commandes
- `/cross-selling` : paires fréquentes, kitting
- `/bundles` : bundles IA
- `/pricing` : inflation achat et remises
- `/pilotage` : métadonnées ETL / SQLite
- `/produits/[reference]` : fiche produit

## Compatibilité backend
Le frontend suppose l'API FastAPI avec ces endpoints :
- `/api/kpis`
- `/api/pareto`
- `/api/meta`
- `/api/produits/tous`
- `/api/produits/{reference}`
- `/api/alertes-ruptures`
- `/api/alertes-critiques-best-sellers`
- `/api/alertes-inflation`
- `/api/cross-selling`
- `/api/bundles`
- `/api/ne-pas-vendre-seul`


## Lancement
```bash
cp .env.example .env.local
npm install
npm run dev
```
