# Smart Inventory — Prime Synergy Group

Plateforme web intelligente de gestion des stocks pour l'aide à la décision d'achat, la prévention des ruptures, l'analyse des produits, le cross-selling, les bundles IA et le pilotage de la dynamique commerciale (flux d'Entrées/Sorties).

## 1) Prérequis

### Backend
- Python 3.10 ou 3.11
- pip
- Accès Internet pour le modèle Groq
- Clé API Groq

### Frontend
- Node.js 18 ou 20
- npm

## 2) Structure de l'Architecture (Clean Code)

Le projet adopte une architecture modulaire pour séparer les responsabilités logiques (ETL) :

- `PFE_Smart_Inventory/`
  - `auto_ingestion.py`
  - `main_etl.py` (Orchestrateur principal)
  - `api.py` (Backend FastAPI)
  - `requirements.txt`
  - `.env`
  - `modules/`
    - `extract.py`
    - `transform/` (Logique métier modulaire)
      - `__init__.py` (Chef d'orchestre de la transformation)
      - `constants.py` (Dictionnaires et règles métiers)
      - `utils.py` (Fonctions de nettoyage et utilitaires)
      - `data_prep.py` (Préparation et catalogue)
      - `analytics.py` (Pareto, KPI, Flux Entrées/Sorties, Pricing)
      - `cross_selling.py` (Market Basket Analysis et Kitting)
      - `ai_bundles.py` (Heuristique et appels API Groq/Llama)
    - `load.py` (Génération du rapport stratégique Excel)
    - `load_db.py` (Synchronisation SQLite)
  - `data/` (Fichiers CSV bruts)
  - `output/` (Base SQLite et rapport Excel)
  - `frontend-smart-inventory/`
    - `.env.example`
    - `package.json`
    - `app/`
    - `components/`
    - `lib/`

## 3) Configuration des variables d'environnement

### Backend
À la racine du projet backend, créer un fichier `.env`.

Exemple :
```env
GROQ_API_KEY=YOUR_GROQ_API_KEY_HERE
PSG_LLAMA_MODEL=llama-3.3-70b-versatile
```

### Frontend
Dans le dossier `frontend-smart-inventory`, créer un fichier `.env.example`.

Exemple :
```env
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000
```

## 4) Installation du backend

Ouvrir un terminal dans le dossier :

```bash
C:\Users\pc\Desktop\PFE_Smart_Inventory
```

Installer les dépendances Python :

```bash
pip install -r requirements.txt
playwright install chromium
```

## 5) Ordre d'exécution du backend

Toujours dans :

```bash
C:\Users\pc\Desktop\PFE_Smart_Inventory
```

Exécuter dans cet ordre :

```bash
python auto_ingestion.py  '''Si vous souhaitez télécharger les dernières données depuis le web (Optionnel si vous avez déjà les CSV dans le dossier data/)'''
python main_etl.py  
python -m uvicorn api:app --reload  
```

### Rôle de chaque commande

- `python auto_ingestion.py`  
  Lance le robot Playwright qui se connecte à la source web et exporte les fichiers CSV de mouvements de stock.

- `python main_etl.py`  
  Lance le pipeline ETL : extraction, transformation, génération du rapport Excel et chargement SQLite.

- `python -m uvicorn api:app --reload`  
  Lance l'API FastAPI en local.

L'API sera disponible sur :

```text
http://127.0.0.1:8000
```

## 6) Installation et exécution du frontend

Ouvrir un deuxième terminal dans :

```bash
C:\Users\pc\Desktop\PFE_Smart_Inventory\frontend-smart-inventory
```

Installer les dépendances frontend :

```bash
npm install
```

Lancer le frontend :

```bash
npm run dev
```

Le site sera accessible sur :

```text
http://localhost:3000
```

## 7) Ordre global recommandé

### Terminal 1 — Backend
```bash
cd /d C:\Users\pc\Desktop\PFE_Smart_Inventory
pip install -r requirements.txt
playwright install chromium
python auto_ingestion.py (si les CSV sont changés dans le dossier data/ )
python main_etl.py  
python -m uvicorn api:app --reload
```

### Terminal 2 — Frontend
```bash
cd /d C:\Users\pc\Desktop\PFE_Smart_Inventory\frontend-smart-inventory
npm install
npm install next-themes
npm run dev
```

## 8) Remarques importantes

- La vraie clé API Groq ne doit jamais être partagée dans le dépôt.
- Le fichier `.env` backend ne doit pas être versionné.
- Le fichier `.env.example` frontend ne doit pas être versionné.
- Le modèle IA utilisé par défaut est `llama-3.3-70b-versatile`.
- Si les données sources changent, il faut relancer :
  1. `python auto_ingestion.py`
  2. `python main_etl.py`

## 9) Dépannage rapide

### L'API ne démarre pas
Vérifier que vous êtes bien dans :
```bash
C:\Users\pc\Desktop\PFE_Smart_Inventory
```

Puis relancer :
```bash
python -m uvicorn api:app --reload
```

### Le frontend ne charge pas les données
Vérifier que :
- l'API tourne bien sur `http://127.0.0.1:8000`
- `NEXT_PUBLIC_API_BASE_URL` est bien défini dans `frontend-smart-inventory/.env.local`

### L'IA Groq ne répond pas
Vérifier :
- que `GROQ_API_KEY` est correcte
- que l'accès Internet fonctionne
- que le quota Groq n'est pas dépassé

## 10) Fichiers fournis pour la configuration

- `.env` : exemple backend
- `frontend-smart-inventory/.env.example` : exemple frontend
- `requirements.txt` : dépendances Python backend
- `package.json` : dépendances frontend
