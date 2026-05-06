# Smart Inventory — Prime Synergy Group

![Statut du Projet](https://img.shields.io/badge/Statut-En_développement-success)
![Version](https://img.shields.io/badge/Version-1.0-blue)
![Python](https://img.shields.io/badge/Python-3.10%2B-blue)
![Next.js](https://img.shields.io/badge/Next.js-16-black)

## 📖 À propos du projet

**Smart Inventory PSG** est une plateforme analytique de bout-en-bout conçue pour **Prime Synergy Group**. Elle vise à optimiser la gestion des stocks B2B de matériel de sécurité électronique (Vidéosurveillance, Réseaux, Contrôle d'accès) répartis sur deux dépôts majeurs (WAREHOUSE et MBTEK). 

Face aux défis d'une gestion de stock réactive, cette plateforme transforme les données brutes de l'ERP en décisions commerciales actionnables, permettant d'éviter les ruptures sur les produits phares et de libérer la trésorerie immobilisée par les stocks dormants.

### 🎯 Objectifs métiers
- **Visibilité immédiate :** Identifier les moteurs de revenus (Best Sellers) et le stock mort (Dormants).
- **Proactivité Supply Chain :** Anticiper les ruptures grâce au calcul dynamique des jours de couverture et des dates de commandes idéales.
- **Rentabilité (Cash Recovery) :** Suggérer des remises d'obsolescence justifiées (Cost-Plus Pricing) tout en surveillant l'inflation des coûts fournisseurs.
- **Augmentation du panier moyen :** Générer des offres groupées (Cross-selling et Bundles) validées par l'Intelligence Artificielle.

### ✨ Fonctionnalités clés
- **Ingestion RPA :** Collecte automatisée des mouvements de stock via Playwright.
- **Pipeline ETL robuste :** Nettoyage, dédoublonnage et transformation via Pandas/SQLite.
- **Classification Pareto (ABC) :** Segmentation automatique du catalogue (Best Sellers, Normaux, Slow Moving, Dormants).
- **IA & Market Basket Analysis :** Détection de paires fréquentes (Algorithme Apriori) et génération de bundles stratégiques justifiés en langage naturel par LLM (Llama-3).
- **Dashboard Interactif :** Interface d'aide à la décision en temps réel (Next.js + FastAPI).

---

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
  - `start.bat` (Lanceur global pour les serveurs et l'ETL)
  - `run_pipeline.py` (Script automatisé pour l'ingestion et la transformation)
  - `auto_ingestion.py`
  - `main_etl.py` (Orchestrateur principal)
  - `api.py` (Backend FastAPI)
  - `requirements.txt`
  - `.env`
  - `modules/`
  - `data/` (Fichiers CSV bruts)
  - `output/` (Base SQLite et rapport Excel)
  - `frontend-smart-inventory/`
    - `.env.example`
    - `package.json`
    - `app/`, `components/`, `lib/`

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
Ouvrir un deuxième terminal dans :
```bash C:\Users\pc\Desktop\PFE_Smart_Inventory\frontend-smart-inventory ``` et installer les dépendances Node :
```bash
npm install
npm install next-themes
```
## 5) Lancement du projet (Workflow Automatisé)
Pour démarrer le projet de manière simple, exécutez le script batch situé à la racine du projet.

Commande de lancement :
Double-cliquez sur ```bash start.bat ``` ou exécutez-le dans le terminal.

Fonctionnement du script :
  - Le script vous demandera : "Voulez-vous lancer la mise a jour des donnees (ETL) AVANT de demarrer l'application ? (o/n)".  
  - Si vous choisissez 'o' (oui) : Le script exécute ```bash run_pipeline.py ```. Ce pipeline lance l'Étape 1 (auto_ingestion.py) puis l'Étape 2 (main_etl.py). Si une erreur se produit durant l'ingestion ou l'ETL, le pipeline est automatiquement interrompu.  
  - Si vous choisissez 'n' (non) : La mise à jour est ignorée et l'application utilisera les données existantes.  
  - Une fois cette étape passée, le lanceur démarre l'API FastAPI (sur ```bash http://127.0.0.1:8000```) dans une nouvelle fenêtre de terminal.  
  - Il démarre simultanément le Frontend Next.js (sur ```bash http://localhost:3000```) dans une autre nouvelle fenêtre.  
  - Vous pouvez ensuite fermer la fenêtre principale du lanceur.


## 6) Lancement manuel (Alternative)

Si vous souhaitez exécuter les éléments séparément :

  - Mise à jour des données : Exécutez ```bash python run_pipeline.py ``` à la racine pour lancer l'ingestion et l'ETL de façon sécurisée.  

  - Backend API : Exécutez ```bash python -m uvicorn api:app --reload ``` à la racine du projet.

  - Frontend : Naviguez dans frontend-smart-inventory et exécutez ```bash npm run dev```.


## 7) Remarques importantes

- La vraie clé API Groq ne doit jamais être partagée dans le dépôt.
- Le fichier `.env` backend ne doit pas être versionné.
- Le fichier `.env.example` frontend ne doit pas être versionné.
- Le modèle IA utilisé par défaut est `llama-3.3-70b-versatile`.

## 8) Dépannage rapide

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

## 9) Fichiers fournis pour la configuration

- `.env` : exemple backend
- `frontend-smart-inventory/.env.example` : exemple frontend
- `requirements.txt` : dépendances Python backend
- `package.json` : dépendances frontend
