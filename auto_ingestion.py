# =============================================================================
# auto_ingestion.py — Robot d'extraction de mouvements de stock
# Version : 2.0 — Logique JS synchronisée avec scraper.js (référence fonctionnelle)
# =============================================================================
# Prérequis :
#   pip install playwright
#   playwright install chromium
# =============================================================================

from playwright.sync_api import sync_playwright
import time
import os
from datetime import datetime

# ==============================================================================
# 1. CONFIGURATION
# ==============================================================================
DEPOTS = [
    {
        "nom": "WAREHOUSE",
        "business_nom_liste": "WAREHOUSE",
        "username": "badr",
        "password": "B12345678",
    },
    {
        "nom": "MBTEK",
        "business_nom_liste": "MBTEK",
        "username": "badr",
        "password": "B12345678",
    },
]

BASE_URL = "https://newtechma.com"

# Dossier de sauvegarde des fichiers CSV
DOSSIER_SORTIE = r"C:\Users\pc\Desktop\PFE_Smart_Inventory\data"

# User-Agent réaliste pour éviter la détection basique
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0.0.0 Safari/537.36"
)

# ==============================================================================
# 2. PATCH ANTI-DÉTECTION (injecté avant chaque page)
#    Masque les traces laissées par Playwright/CDP qui trahissent le bot
# ==============================================================================
STEALTH_SCRIPT = """
    // Masquer navigator.webdriver (indicateur #1 de bot)
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });

    // Simuler des plugins réalistes (Chrome vide = suspect)
    Object.defineProperty(navigator, 'plugins', {
        get: () => [
            { name: 'Chrome PDF Plugin' },
            { name: 'Chrome PDF Viewer' },
            { name: 'Native Client' },
        ],
    });

    // Simuler des langues réalistes
    Object.defineProperty(navigator, 'languages', { get: () => ['fr-FR', 'fr', 'en-US', 'en'] });

    // Supprimer la trace CDP (Chrome DevTools Protocol)
    delete window.cdc_adoQpoasnfa76pfcZLmcfl_Array;
    delete window.cdc_adoQpoasnfa76pfcZLmcfl_Promise;
    delete window.cdc_adoQpoasnfa76pfcZLmcfl_Symbol;
"""

# ==============================================================================
# 3. SCRIPT JS D'EXTRACTION — MIROIR EXACT DE scraper.js (référence 100% fonctionnelle)
# ==============================================================================
JS_SCRAPER = r"""
async (nomDepot) => {
    const BASE  = window.location.origin;
    const DELAY = 400;
    const sleep = ms => new Promise(r => setTimeout(r, ms));

    function getIdsFromDOM() {
        const ids = [...document.querySelectorAll('tr[prd-id]')]
            .map(tr => +tr.getAttribute('prd-id'))
            .filter(Boolean);
        return [...new Set(ids)].sort((a, b) => a - b);
    }

    async function scrapeProduct(id) {
        let ref = '', nom = '', categorie = '', stock = '', cout = '', prixVente = '';

        try {
            const resp = await fetch(
                `${BASE}/sections/stock/product?id=${id}&order=date&sort=DESC`,
                { credentials: 'include' }
            );

            if (!resp.ok) {
                return [{
                    depot: nomDepot, id,
                    ref: `HTTP_${resp.status}`, nom: resp.statusText,
                    categorie: '', stock: '', cout: '', prixVente: '',
                    date: '', operation: 'ERREUR_HTTP', partenaire: '',
                    quantite: '', prixUnit: ''
                }];
            }

            const doc    = new DOMParser().parseFromString(await resp.text(), 'text/html');
            const tables = doc.querySelectorAll('table');

            if (!tables.length) {
                return [{
                    depot: nomDepot, id,
                    ref: 'NO_TABLE', nom: 'Page sans tableau',
                    categorie: '', stock: '', cout: '', prixVente: '',
                    date: '', operation: 'ERREUR_PARSE', partenaire: '',
                    quantite: '', prixUnit: ''
                }];
            }

            tables[0].querySelectorAll('tr').forEach(tr => {
                const th = tr.querySelector('th');
                const td = tr.querySelector('td');
                if (!th || !td) return;
                const lbl = th.textContent.trim();
                const val = td.textContent.trim();
                if (lbl === 'Référence')     ref       = val;
                if (lbl === 'Nom')           nom       = val;
                if (lbl === 'Catégorie')     categorie = val;
                if (lbl === 'Stock')         stock     = val.replace(/[^0-9.\-]/g, '');
                if (lbl === 'Coût')          cout      = val.replace(/[^0-9.\-]/g, '');
                if (lbl === 'Prix de vente') prixVente = val.replace(/[^0-9.\-]/g, '');
            });

            if (!ref && !nom) {
                return [{
                    depot: nomDepot, id,
                    ref: 'VIDE', nom: 'Données absentes du HTML',
                    categorie: '', stock: '', cout: '', prixVente: '',
                    date: '', operation: 'ERREUR_CONTENU', partenaire: '',
                    quantite: '', prixUnit: ''
                }];
            }

            const base = { depot: nomDepot, id, ref, nom, categorie, stock, cout, prixVente };

            const mouvTable = tables[2];
            if (!mouvTable) {
                return [{ ...base, date: '', operation: 'AUCUN_MOUVEMENT', partenaire: '', quantite: '', prixUnit: '' }];
            }

            const rows = [...mouvTable.querySelectorAll('tbody tr')];
            if (!rows.length) {
                return [{ ...base, date: '', operation: 'AUCUN_MOUVEMENT', partenaire: '', quantite: '', prixUnit: '' }];
            }

            return rows.flatMap(tr => {
                const c = tr.querySelectorAll('td');
                if (c.length < 5) return [];
                return [{
                    ...base,
                    date:       c[0].textContent.trim(),
                    operation:  c[1].textContent.trim(),
                    partenaire: c[2].textContent.trim(),
                    quantite:   c[3].textContent.trim().replace(/[^0-9.\-]/g, ''),
                    prixUnit:   c[4].textContent.trim().replace(/[^0-9.\-]/g, ''),
                }];
            });

        } catch (e) {
            return [{
                depot: nomDepot, id,
                ref: 'CRASH_JS', nom: String(e),
                categorie: '', stock: '', cout: '', prixVente: '',
                date: '', operation: 'CRASH', partenaire: '',
                quantite: '', prixUnit: ''
            }];
        }
    }

    const allRows = [];
    const ids = getIdsFromDOM();

    if (ids.length === 0) return 'ERREUR: Aucun produit (ID) trouvé sur la page.';

    for (let i = 0; i < ids.length; i++) {
        const rows = await scrapeProduct(ids[i]);
        rows.forEach(r => allRows.push(r));
        await sleep(DELAY);
    }

    const esc = v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const headers = [
        'Dépôt','ID','Référence','Nom','Catégorie','Stock','Coût',
        'Prix de vente','Date','Opération','Partenaire','Quantité','Prix unitaire'
    ];
    const csv = '\uFEFF' + [
        headers.map(esc).join(';'),
        ...allRows.map(r => [
            r.depot, r.id, r.ref, r.nom, r.categorie, r.stock,
            r.cout,  r.prixVente, r.date, r.operation,
            r.partenaire, r.quantite, r.prixUnit
        ].map(esc).join(';'))
    ].join('\n');

    return csv;
}
"""

# ==============================================================================
# 4. MOTEUR D'AUTOMATISATION
# ==============================================================================
def extraire_donnees(depot_info: dict, browser) -> bool:
    nom = depot_info["nom"]
    print(f"\n{'='*60}")
    print(f"[{nom}] 🔄  Début de l'ingestion...")
    print(f"{'='*60}")

    context = browser.new_context(
        user_agent=USER_AGENT,
        locale="fr-FR",
        timezone_id="Africa/Casablanca",
        viewport={"width": 1366, "height": 768},
    )

    context.add_init_script(STEALTH_SCRIPT)

    page = context.new_page()
    page.add_init_script("Object.defineProperty(navigator, 'webdriver', { get: () => undefined })")

    try:
        print(f"[{nom}] 🔑  Connexion...")
        page.goto(f"{BASE_URL}/login", wait_until="domcontentloaded")
        page.wait_for_timeout(1500)

        page.locator("select").first.select_option(label=depot_info["business_nom_liste"])
        page.wait_for_timeout(500)

        page.locator(
            'input[name="username"], input[name="email"], '
            'input[type="text"], input[type="email"]'
        ).first.fill(depot_info["username"])

        page.locator(
            'input[type="password"], input[name="password"]'
        ).first.fill(depot_info["password"])

        page.locator(
            'button[type="submit"], input[type="submit"], button:has-text("Login")'
        ).first.click()

        page.wait_for_timeout(3000)
        print(f"[{nom}] ✅  Connecté.")

        print(f"[{nom}] 🌐  Accès à la liste produits...")
        page.goto(
            f"{BASE_URL}/sections/stock/category?id=all",
            wait_until="domcontentloaded",
        )
        page.wait_for_selector("tr[prd-id]", timeout=20000)

        print(f"[{nom}] ⬇️   Chargement de tous les produits (scroll infini)...")
        last_count = 0
        stable_rounds = 0

        while stable_rounds < 4:
            page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
            page.wait_for_timeout(1500)

            current_count = page.locator("tr[prd-id]").count()
            if current_count == last_count:
                stable_rounds += 1
            else:
                stable_rounds = 0
                print(f"   ↳ {current_count} produits détectés...")
            last_count = current_count

        print(f"[{nom}] ✅  {last_count} produits chargés au total.")

        print(f"[{nom}] ⏸️   Pause de sécurité (5s)...")
        page.wait_for_timeout(5000)

        print(f"[{nom}] ⏳  Extraction en cours (ne fermez pas la fenêtre)...")
        csv_data = page.evaluate(JS_SCRAPER, depot_info["nom"])

        if isinstance(csv_data, str) and csv_data.startswith("ERREUR"):
            print(f"[{nom}] ❌  Échec JS : {csv_data}")
            return False

        if not csv_data or len(csv_data.strip()) == 0:
            print(f"[{nom}] ❌  Le script JS a retourné un résultat vide.")
            return False

        # ── ÉTAPE 5 : SAUVEGARDE CORRIGÉE ───────────────────────────────────
        date_jour = datetime.now().strftime("%Y-%m-%d")
        os.makedirs(DOSSIER_SORTIE, exist_ok=True)

        filename = f"mouvements_stock_{nom}_{date_jour}.csv"
        filepath = os.path.join(DOSSIER_SORTIE, filename)

        with open(filepath, "w", encoding="utf-8-sig") as f:
            f.write(csv_data)

        line_count = csv_data.count("\n")
        print(f"[{nom}] ✅  {line_count} lignes exportées → {filepath}")
        return True

    except Exception as e:
        print(f"[{nom}] ❌  Erreur critique : {e}")
        return False

    finally:
        context.close()


# ==============================================================================
# 5. POINT D'ENTRÉE
# ==============================================================================
if __name__ == "__main__":
    print("=" * 60)
    print("  🚀  PIPELINE D'INGESTION — MOUVEMENTS DE STOCK  🚀")
    print("=" * 60)

    start = time.time()
    results = {}

    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=False,
            args=[
                "--disable-blink-features=AutomationControlled",
                "--no-sandbox",
                "--disable-dev-shm-usage",
                "--disable-infobars",
                "--window-size=1366,768",
            ],
        )

        for depot in DEPOTS:
            success = extraire_donnees(depot, browser)
            results[depot["nom"]] = "✅ OK" if success else "❌ ÉCHEC"
            time.sleep(3)

        browser.close()

    elapsed = round(time.time() - start, 1)

    print("\n" + "=" * 60)
    print(f"  🏁  Pipeline terminé en {elapsed}s")
    print("  RÉSULTATS :")
    for depot_nom, status in results.items():
        print(f"    {status}  {depot_nom}")
    print("=" * 60)