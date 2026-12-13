# Smart Inventory — Prime Synergy Group

![Statut du Projet](https://img.shields.io/badge/Statut-En_développement-success)
![Version](https://img.shields.io/badge/Version-1.1-blue)
![Python](https://img.shields.io/badge/Python-3.10%2B-blue)
![Next.js](https://img.shields.io/badge/Next.js-16-black)

## 📖 À propos du projet

**Smart Inventory PSG** est une plateforme analytique de bout en bout conçue pour le pilotage intelligent des stocks B2B de **Prime Synergy Group**.

Le projet s’applique à la branche de distribution B2B spécialisée dans le matériel de sécurité électronique : vidéosurveillance, réseaux, câblage et contrôle d’accès. Les stocks sont répartis sur deux dépôts principaux : **WAREHOUSE** et **MBTEK**.

La solution transforme les données brutes issues de l’ERP en indicateurs opérationnels exploitables afin d’aider l’entreprise à prendre de meilleures décisions commerciales, logistiques et financières.

Elle permet notamment de :

- protéger les références stratégiques ;
- réduire les ruptures opérationnelles ;
- identifier les produits dormants et les slow moving ;
- proposer des remises de déstockage ;
- détecter les opportunités de cross-selling et de bundles ;
- fournir une interface décisionnelle claire via FastAPI et Next.js.

---

## 🎯 Objectifs métiers

Les principaux objectifs de la plateforme sont :

- **Visibilité immédiate :** identifier les moteurs de revenus, les Best Sellers, les références normales, les Slow Moving et les Dormants.
- **Proactivité Supply Chain :** anticiper les ruptures grâce au calcul de la vitesse de vente, de la couverture de stock et des alertes critiques.
- **Optimisation financière :** réduire la trésorerie immobilisée dans les stocks dormants grâce à des actions de déstockage.
- **Rentabilité :** proposer des prix et remises cohérents à travers un moteur de Cost-Plus Pricing avec décote d’obsolescence.
- **Augmentation du panier moyen :** générer des recommandations de cross-selling et de bundles à partir des données de vente.
- **Aide à la décision :** centraliser les indicateurs dans un dashboard analytique moderne et exploitable.

---

## ✨ Fonctionnalités principales

### Ingestion et pipeline

- Extraction automatisée des mouvements depuis l’ERP grâce à une couche RPA.
- Collecte des données des dépôts WAREHOUSE et MBTEK.
- Fusion, nettoyage, normalisation et dédoublonnage des données.
- Génération d’un rapport Excel analytique.
- Synchronisation des résultats dans une base SQLite.

### Classification catalogue

- Classification Pareto ABC basée sur la valeur de rotation annuelle.
- Segmentation automatique du catalogue en quatre familles métier :
  - Best Sellers ;
  - Normaux ;
  - Slow Moving ;
  - Dormants.

### Approvisionnement

- Calcul de la vitesse de vente.
- Calcul de la couverture de stock.
- Détection des ruptures opérationnelles.
- Priorisation des Best Sellers critiques.
- Exclusion des dormants et des références inactives sans stock afin d’éviter les fausses alertes.

### Dormance et déstockage

- Scoring métier explicable basé sur :
  - le stock disponible ;
  - les ventes sur 365 jours ;
  - le niveau d’inactivité ;
  - la classe Pareto ;
  - la valeur immobilisée ;
  - le potentiel de récupération de trésorerie.

- Segmentation des produits selon leur situation :
  - dormance confirmée ;
  - slow moving à traiter ;
  - inactif sans stock ;
  - produit actif hors dormance.

- Recommandations de déstockage, de remises et de bundles.

### Pricing

- Suivi des hausses de coût d’achat.
- Calcul du prix de vente suggéré.
- Application de remises limitées aux cas pertinents de déstockage.
- Préservation des Best Sellers actifs hors logique de liquidation.

### Cross-selling et bundles

- Analyse des paniers fréquents.
- Détection automatique des associations de produits.
- Utilisation de l’algorithme Apriori pour identifier les produits souvent achetés ensemble.
- Génération de bundles recommandés.
- Validation et enrichissement des bundles par LLM.
- Calcul du potentiel de cash recovery.

### Dashboard décisionnel

- Interface frontend développée avec Next.js.
- API backend développée avec FastAPI.
- Visualisation des KPIs, du catalogue, des alertes, du scoring, du pricing et des recommandations commerciales.
- Consultation détaillée des fiches produits.

---

## 🧠 Méthodes utilisées

Le projet combine plusieurs méthodes de data engineering, d’analyse métier et d’intelligence artificielle :

- **RPA :** automatisation de l’extraction des données depuis l’ERP.
- **ETL :** extraction, transformation et chargement des données.
- **Analyse Pareto ABC :** classification des produits selon leur contribution à la valeur de rotation.
- **Scoring métier :** priorisation des produits dormants et à déstocker.
- **Cost-Plus Pricing :** calcul de prix à partir du coût d’achat et d’une marge cible.
- **Décote d’obsolescence :** réduction adaptée aux produits à faible rotation ou dormants.
- **Market Basket Analysis :** analyse des associations d’achat.
- **Algorithme Apriori :** détection des paires de produits fréquemment achetées ensemble.
- **LLM :** validation et génération d’argumentaires commerciaux pour les bundles.

---

## 🏗️ Architecture

```text
ERP newtechma.com
→ Ingestion automatisée RPA
→ Pipeline ETL Python / Pandas
→ Analyse Pareto, approvisionnement, scoring, pricing, bundles
→ Base SQLite
→ API FastAPI
→ Dashboard Next.js
```

---

## 🧩 Organisation du projet

```text
PFE_Smart_Inventory/
│
├── auto_ingestion.py
├── main_etl.py
├── run_pipeline.py
├── api.py
├── requirements.txt
├── start_app.bat
│
├── modules/
│   ├── extract.py
│   ├── load.py
│   ├── load_db.py
│   └── transform/
│       ├── analytics.py
│       ├── data_prep.py
│       ├── scoring_dormance.py
│       ├── cross_selling.py
│       └── ai_bundles.py
│
├── data/
├── output/
│
└── frontend-smart-inventory/
    ├── app/
    ├── components/
    └── lib/
```

---

## ⚙️ Installation backend

```bash
pip install -r requirements.txt
playwright install chromium
cp .env.example .env   # puis renseigner les identifiants ERP et la clé Groq
```

---

## ▶️ Lancement du projet

Le projet se lance depuis le fichier `start_app.bat` situé à la racine du projet.

### Méthode recommandée

Double-cliquer sur le fichier suivant :

```text
start_app.bat
```

Ce lanceur centralise le démarrage du projet et évite de lancer manuellement chaque service dans des terminaux séparés.

### Lancement depuis le terminal Windows

Depuis la racine du projet :

```bash
start_app.bat
```

ou :

```bash
./start_app.bat
```

### Ce que le lanceur démarre

Selon la configuration du projet, `start_app.bat` permet de lancer automatiquement les services nécessaires au fonctionnement local de Smart Inventory PSG, notamment :

- le backend FastAPI ;
- le frontend Next.js ;
- les scripts d’orchestration prévus dans le projet.

Les commandes manuelles comme `python -m uvicorn api:app --reload` ou `npm run dev` restent utiles uniquement pour le débogage séparé du backend ou du frontend.

---

## 📊 Technologies utilisées

- Python
- Pandas
- Playwright
- python-dotenv
- SQLite
- FastAPI
- Next.js
- TypeScript
- Llama-3 via Groq
- Apriori / Market Basket Analysis
- Excel / OpenPyXL

---


## ▶️ Lancement de l’ingestion RPA seule

L’ingestion RPA peut être lancée séparément uniquement si l’on souhaite régénérer les fichiers CSV depuis l’ERP.

```bash
python auto_ingestion.py
```

Cette commande :

1. charge les identifiants depuis `.env` ;
2. ouvre Chromium avec Playwright ;
3. se connecte à l’ERP ;
4. extrait les mouvements des dépôts WAREHOUSE et MBTEK ;
5. génère les fichiers CSV dans le dossier `data/`.

Pour lancer l’application complète, utiliser plutôt `start_app.bat` à la racine du projet.

---


