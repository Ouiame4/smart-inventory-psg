@echo off
chcp 65001 >nul
setlocal

title Smart Inventory PSG - Lanceur

echo ========================================
echo    LANCEMENT SMART INVENTORY PSG
echo ========================================
echo.

REM 1. Mise a jour des donnees depuis l'ERP
set /p choix_ingestion="Voulez-vous lancer la mise a jour des donnees depuis l'ERP (auto_ingestion.py) ? (o/n) : "

if /i "%choix_ingestion%"=="o" (
    echo.
    echo [1/3] Lancement de l'ingestion ERP...
    python run_pipeline.py --ingestion-only
    if errorlevel 1 (
        echo.
        echo ERREUR : l'ingestion a echoue. Les serveurs ne seront pas lances.
        pause
        exit /b 1
    )
) else (
    echo.
    echo [1/3] Ingestion ERP ignoree. Les fichiers CSV existants seront conserves.
)

echo.
REM 2. Recalcul analytique ETL
set /p choix_etl="Voulez-vous lancer le recalcul analytique ETL (main_etl.py) avant de demarrer l'application ? (o/n) : "

if /i "%choix_etl%"=="o" (
    echo.
    echo [2/3] Lancement du pipeline ETL analytique...
    python run_pipeline.py --etl-only
    if errorlevel 1 (
        echo.
        echo ERREUR : l'ETL a echoue. Les serveurs ne seront pas lances.
        pause
        exit /b 1
    )
) else (
    echo.
    echo [2/3] ETL ignore. Le dashboard utilisera la derniere base SQLite disponible.
)

if /i "%choix_ingestion%"=="o" if /i not "%choix_etl%"=="o" (
    echo.
    echo ATTENTION : vous avez mis a jour les CSV, mais vous n'avez pas relance l'ETL.
    echo Le dashboard n'affichera pas ces nouvelles donnees tant que main_etl.py n'est pas execute.
)

echo.
echo ========================================
echo    DEMARRAGE DES SERVEURS
echo ========================================
echo.

REM 3. Lancement des serveurs
echo [3/3 - API] Demarrage de l'API FastAPI dans une nouvelle fenetre...
start "API Backend" cmd /k "python -m uvicorn api:app --reload"

echo [3/3 - FRONT] Demarrage du Frontend Next.js dans une nouvelle fenetre...
start "Frontend Next.js" cmd /k "cd frontend-smart-inventory && npm run dev"

echo.
echo ========================================
echo    Les serveurs Web et API sont lances.
echo ========================================
echo.
echo Tu peux fermer cette fenetre principale, l'application tourne dans les deux nouvelles fenetres.
pause
endlocal
