@echo off
title Smart Inventory PSG - Lanceur
echo ========================================
echo    LANCEMENT SMART INVENTORY PSG
echo ========================================
echo.

:: 1. Etape de mise à jour des données
set /p choix="Voulez-vous lancer la mise a jour des donnees (ETL) AVANT de demarrer l'application ? (o/n) : "

if /i "%choix%"=="o" (
    echo.
    echo ⏳ Lancement du pipeline ETL en cours...
    python run_pipeline.py
    echo ✅ Pipeline ETL termine.
) else (
    echo.
    echo ⏭️ Mise a jour ignoree. Utilisation des donnees existantes.
)

echo.
echo ========================================
echo    DEMARRAGE DES SERVEURS
echo ========================================
echo.

:: 2. Etape de lancement des serveurs
echo [1/2] Demarrage de l'API FastAPI dans une nouvelle fenetre...
start "API Backend" cmd /k "python -m uvicorn api:app --reload"

echo [2/2] Demarrage du Frontend Next.js dans une nouvelle fenetre...
start "Frontend Next.js" cmd /k "cd frontend-smart-inventory && npm run dev"

echo.
echo ========================================
echo ✅ Les serveurs Web et API sont lances !
echo ========================================
echo.
echo Tu peux fermer cette fenetre principale, l'application tourne !
pause