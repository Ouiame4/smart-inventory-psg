import subprocess
from datetime import datetime

def run_pipeline():
    print("========================================")
    print("   PIPELINE SMART INVENTORY PSG         ")
    print("========================================")
    print(f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] Démarrage immédiat...\n")

    try:
        # 1. Lancer l'ingestion
        print("⏳ Étape 1 : Exécution de auto_ingestion.py...")
        # L'option check=True permet d'arrêter le script si une erreur se produit
        subprocess.run(["python", "auto_ingestion.py"], check=True)
        print("✅ Étape 1 terminée avec succès.\n")
        
        # 2. Lancer l'ETL
        print("⏳ Étape 2 : Exécution de main_etl.py...")
        subprocess.run(["python", "main_etl.py"], check=True)
        print("✅ Étape 2 terminée avec succès.\n")
        
        print(f"🎉 [{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] Mise à jour des données terminée ! ")
        print("Tu peux maintenant consulter tes dashboards.")

    except subprocess.CalledProcessError as e:
        print(f"\n❌ Une erreur s'est produite lors de l'exécution.")
        print(f"Le script {e.cmd} a échoué. Le pipeline est interrompu.")

if __name__ == "__main__":
    run_pipeline()