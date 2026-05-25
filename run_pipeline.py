import argparse
import subprocess
import sys
from datetime import datetime


def _run_step(label: str, command: list[str]) -> bool:
    print(f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] {label}")
    try:
        subprocess.run(command, check=True)
        print(f"OK - {label} termine avec succes.\n")
        return True
    except subprocess.CalledProcessError as e:
        print("\nERREUR - Une etape du pipeline a echoue.")
        print(f"Commande en erreur : {' '.join(e.cmd)}")
        print(f"Code retour : {e.returncode}")
        return False


def run_pipeline(run_ingestion: bool = True, run_etl: bool = True) -> int:
    print("========================================")
    print("   PIPELINE SMART INVENTORY PSG")
    print("========================================")
    print(f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] Demarrage...\n")

    if not run_ingestion and not run_etl:
        print("Aucune etape selectionnee. Rien a executer.")
        return 0

    if run_ingestion:
        ok = _run_step(
            "Etape 1 : ingestion ERP avec auto_ingestion.py",
            [sys.executable, "auto_ingestion.py"],
        )
        if not ok:
            print("Pipeline interrompu pendant l'ingestion.")
            return 1
    else:
        print("Etape 1 ignoree : ingestion ERP non lancee.\n")

    if run_etl:
        ok = _run_step(
            "Etape 2 : transformation analytique avec main_etl.py",
            [sys.executable, "main_etl.py"],
        )
        if not ok:
            print("Pipeline interrompu pendant l'ETL.")
            return 1
    else:
        print("Etape 2 ignoree : ETL analytique non lance.\n")

    print(f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] Pipeline termine.")
    if run_etl:
        print("La base SQLite et le rapport Excel ont ete recalcules.")
    else:
        print("Attention : le dashboard utilise encore la derniere base SQLite disponible.")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Pipeline Smart Inventory PSG")
    parser.add_argument(
        "--ingestion-only",
        action="store_true",
        help="Lance uniquement auto_ingestion.py",
    )
    parser.add_argument(
        "--etl-only",
        action="store_true",
        help="Lance uniquement main_etl.py",
    )
    args = parser.parse_args()

    if args.ingestion_only and args.etl_only:
        print("Erreur : utilisez soit --ingestion-only, soit --etl-only, pas les deux.")
        return 2

    if args.ingestion_only:
        return run_pipeline(run_ingestion=True, run_etl=False)

    if args.etl_only:
        return run_pipeline(run_ingestion=False, run_etl=True)

    # Comportement historique : sans option, on lance ingestion + ETL.
    return run_pipeline(run_ingestion=True, run_etl=True)


if __name__ == "__main__":
    sys.exit(main())
