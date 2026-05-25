# Smart Inventory — Prime Synergy Group

## À propos du projet

**Smart Inventory PSG** est une plateforme analytique de bout en bout pour le pilotage des stocks B2B de Prime Synergy Group : vidéosurveillance, réseaux, câblage et contrôle d’accès.

La solution transforme les mouvements ERP en indicateurs opérationnels exploitables pour :

- protéger les références stratégiques ;
- réduire les ruptures opérationnelles ;
- identifier les dormants et les slow moving ;
- proposer des remises de déstockage ;
- détecter les opportunités de cross-selling et de bundles ;
- fournir une interface décisionnelle claire via FastAPI et Next.js.

## Fonctionnalités principales

### Ingestion et pipeline

- Extraction automatisée des mouvements depuis l’ERP.
- Fusion des données WAREHOUSE et MBTEK.
- Nettoyage, normalisation et historisation.
- Génération d’un rapport Excel et synchronisation SQLite.

### Classification catalogue

- Classification Pareto ABC sur la valeur de rotation annuelle.
- Séparation claire des familles métier :
  - Best Sellers ;
  - Normaux ;
  - Slow Moving ;
  - Dormants.

### Approvisionnement

- Calcul de la vitesse de vente.
- Calcul de la couverture historique.
- Détection des ruptures opérationnelles.
- Priorisation des Best Sellers critiques.
- Exclusion des dormants et des références inactives sans stock pour éviter les fausses alertes.

### Dormance et déstockage

- Scoring métier explicable basé sur :
  - stock disponible ;
  - ventes sur 365 jours ;
  - inactivité ;
  - classe Pareto ;
  - valeur immobilisée ;
  - potentiel de récupération de trésorerie.
- Segmentation :
  - dormance confirmée ;
  - slow moving à traiter ;
  - inactif sans stock ;
  - produit actif hors dormance.
- Recommandations de déstockage, remises et bundles.

### Pricing

- Suivi des hausses de coût d’achat.
- Calcul du prix de vente suggéré.
- Remises limitées aux cas pertinents de déstockage.
- Préservation des Best Sellers actifs hors remise de liquidation.

### Cross-selling et bundles

- Analyse de paniers fréquents.
- Détection des associations de produits.
- Génération de bundles recommandés.
- Calcul du potentiel de cash recovery.

## Architecture

```text
ERP newtechma.com
→ Ingestion automatisée
→ Pipeline ETL Python / Pandas
→ Analyse Pareto, approvisionnement, scoring, pricing, bundles
→ SQLite
→ FastAPI
→ Dashboard Next.js
```

## Installation backend

```bash
pip install -r requirements.txt
playwright install chromium
```

## Lancement du pipeline

```bash
python main_etl.py
```

## Lancement API

```bash
python -m uvicorn api:app --reload
```

## Lancement frontend

```bash
cd frontend-smart-inventory
npm install
npm run dev
```

