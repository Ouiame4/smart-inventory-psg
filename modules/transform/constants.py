# modules/transform/constants.py
from __future__ import annotations

TRUE_DUPLICATE_REFERENCE_ALIASES = {
    "12V 2A": "12V-2A",
    "ARCHER C60": "ARCHER-C60",
    "DH-HAC-HDW1500TLMP-IL-A-": "DH-HAC-HDW1500TLMP-IL-A",
    "DH-HAC-HFW1500TLMP-IL-A-": "DH-HAC-HFW1500TLMP-IL-A",
    "DH-PFM922I-6UN-C-V2-": "DH-PFM922I-6UN-C-V2",
    "DH-XVR1B04-I-": "DH-XVR1B04-I",
    "DH-XVR1B04H-I-": "DH-XVR1B04H-I",
    "DH-XVR1B08H-I-": "DH-XVR1B08H-I",
    "DH-XVR1B16H-I-": "DH-XVR1B16H-I",
    "HDMI 1.5M": "HDMI-1.5M",
    "RG-EW300PRO": "RG-EW300 PRO",
    "RG-RAP 2200E": "RG-RAP2200E",
    "RG59-500M": "RG59 500M",
    "USB-1.5M": "USB 1.5M",
    "USB-3M": "USB 3M",
    "USB-5M": "USB 5M",
    "VGA-1.5M": "VGA 1.5M",
    "VGA-15M": "VGA 15M",
    "VGA-20M": "VGA 20M",
    "USB 1,5M": "USB 1.5M",
    "VGA 1,5M": "VGA 1.5M",
    "16H0T-ITF": "DS-2CE16H0T-ITF",
    "DS-2CE16K0T-L TS": "DS-2CE16K0T-LTS",
    "DS-2CE17KOT-LFS": "DS-2CE17K0T-LFS",
    "DS-2CE76DOT-LMFS": "DS-2CE76D0T-LMFS",
    "DS-2CE78K0T-L TS": "DS-2CE78K0T-LTS",
    "MT-22-L": "MT-22L",
    "UH0-P1A-M5F4D": "UHO-P1A-M5F4D",
}

BASKET_ID_COLUMNS = [
    "Pièce", "Piece", "N° Pièce", "N° Piece", "N Piece",
    "N° Document", "Document", "Numéro", "Numero", "Facture", "BL", "Bon",
]

FAMILY_KEYWORDS = {
    "camera_analog": ["DS-2CE", "DH-HAC", "HAC-HDW", "HAC-HFW", "HAC-B2A", "HAC-T", "ANALOG", "AHD", "TVI", "CVI", "HDCVI"],
    "camera_ip":     ["IP CAMERA", "IPC", "DS-2CD", "DS-2DE", "DH-IPC", "UAC", "ETANCH IP", "DOME IP", "BULLET IP", "COLORVU", "PTZ IP"],
    "camera":        ["CAMERA", "CAMERAS", "CAMÉRA", "CAMÉRAS", "DOME", "BULLET", "ETANCH", "PTZ", "360", "FISHEYE"],
    "recorder_analog": ["DVR", "XVR", "COOPER", "ENREGISTREUR ANALOG"],
    "recorder_ip":     ["NVR", "ENREGISTREUR IP", "ENREGISTREUR RESEAU"],
    "recorder":      ["ENREGISTREUR", "VIDEO RECORDER"],
    "storage":       ["DISQUE", "HDD", "SSD", "MEMOIRE", "MEMORY", "CARTE SD", "SD CARD"],
    "network":       ["ROUTER", "SWITCH", "POE", "ACCESS POINT", "P ACCES", "AP ", "RG-", "TPLINK", "ARCHER", "RAP", "EW300", "INJECTEUR", "MESH"],
    "power":         ["12V", "ADAPTATEUR", "ADAPTER", "POWER", "ALIMENTATION", "BLOC", "TRANSFO", "TRANSFORM", "UPS", "BATTERIE"],
    "cable_coax":    ["RG59", "COAX", "BNC", "JACKET"],
    "cable_rj45":    ["CAT6", "CAT5", "CAT7", "RJ45", "UTP", "FTP", "PLUG-CAT", "WDLINK"],
    "cable":         ["CABLE", "VGA", "HDMI", "USB", "CORDON"],
    "mount":         ["SUPPORT", "BRACKET", "BOITE", "BOX", "MURAL", "JUNCTION", "BASE"],
    "display":       ["MONITOR", "MONITEUR", "ECRAN", "SCREEN", "TV"],
    "access_control":["CONTROL", "ACCES", "ACCESS", "LECTEUR", "BADGE", "SERRURE", "LOCK", "INTERPHONE", "VIDEOPHONE", "DOORBELL"],
}

_ANALOG_FAMILIES = {"camera_analog", "recorder_analog", "cable_coax"}
_IP_FAMILIES     = {"camera_ip",     "recorder_ip",     "cable_rj45", "network"}

FAMILY_COMPATIBILITY = {
    "camera_analog": {
        "recorder_analog": 1.0, "cable_coax": 0.95, "power": 0.90, "mount": 0.85, "storage": 0.75,
        "recorder": 0.60, "recorder_ip": 0.10, "cable_rj45": 0.10, "network": 0.10, "camera_ip": 0.05,
    },
    "camera_ip": {
        "recorder_ip": 1.0, "cable_rj45": 0.95, "network": 0.90, "power": 0.80, "storage": 0.80,
        "mount": 0.85, "recorder": 0.60, "recorder_analog": 0.10, "cable_coax": 0.05, "camera_analog": 0.05,
    },
    "camera": {
        "recorder": 0.80, "recorder_analog": 0.70, "recorder_ip": 0.70, "storage": 0.75, "power": 0.85, 
        "mount": 0.85, "cable": 0.65, "cable_coax": 0.50, "cable_rj45": 0.50,
    },
    "recorder_analog": {
        "camera_analog": 1.0, "cable_coax": 0.90, "storage": 0.95, "power": 0.70, "display": 0.80,
        "camera_ip": 0.10, "cable_rj45": 0.15, "recorder_ip": 0.05,
    },
    "recorder_ip": {
        "camera_ip": 1.0, "cable_rj45": 0.90, "network": 0.85, "storage": 0.95, "power": 0.70,
        "display": 0.80, "camera_analog": 0.10, "cable_coax": 0.10, "recorder_analog": 0.05,
    },
    "recorder": {
        "camera": 0.80, "camera_analog": 0.65, "camera_ip": 0.65, "storage": 0.90, "cable": 0.70, 
        "cable_coax": 0.55, "cable_rj45": 0.55, "power": 0.70, "display": 0.80,
    },
    "storage": {"recorder": 0.90, "recorder_analog": 0.85, "recorder_ip": 0.85, "camera": 0.70},
    "cable_coax": {
        "recorder_analog": 0.90, "camera_analog": 0.90, "power": 0.60, "mount": 0.55,
        "camera_ip": 0.05, "recorder_ip": 0.05, "cable_rj45": 0.10, "network": 0.10,
    },
    "cable_rj45": {
        "recorder_ip": 0.90, "camera_ip": 0.90, "network": 0.95, "power": 0.60, "mount": 0.50,
        "camera_analog": 0.05, "recorder_analog": 0.05, "cable_coax": 0.10,
    },
    "cable": {"display": 0.90, "recorder": 0.75, "recorder_analog": 0.65, "recorder_ip": 0.65, "camera": 0.60, "network": 0.70},
    "network": {"camera_ip": 0.90, "recorder_ip": 0.85, "cable_rj45": 0.90, "power": 0.75, "access_control": 0.70, "camera_analog": 0.10},
    "power": {"camera_analog": 0.90, "camera_ip": 0.80, "camera": 0.85, "recorder_analog": 0.70, "recorder_ip": 0.70, "network": 0.75, "access_control": 0.75},
    "mount": {"camera": 0.85, "camera_analog": 0.85, "camera_ip": 0.85, "display": 0.80, "access_control": 0.70},
    "display": {"recorder": 0.85, "recorder_analog": 0.85, "recorder_ip": 0.85, "cable": 0.80, "mount": 0.80},
    "access_control": {"network": 0.70, "power": 0.75, "cable": 0.80, "cable_rj45": 0.75},
}

_DEFAULT_NE_PAS_VENDRE_SEUL_CATEGORIES = ["ACCESSOIRE", "ACCESSOIRES", "FICHE", "FICHES", "CONNECTEUR", "CONNECTEURS"]
_DEFAULT_NE_PAS_VENDRE_SEUL_PRIX_MAX = 50.0

_GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"
DEFAULT_BUNDLE_AI_MODEL = "llama-3.3-70b-versatile"
_DEFAULT_AI_MODELS = [
    "llama-3.3-70b-versatile",
    "llama-3.1-70b-versatile",
    "llama-3.1-8b-instant",
]
_BUNDLE_CACHE_COLUMNS = [
    "Produit_Appel", "Ref_Appel", "Produit_A_Liquider", "Ref_A_Liquider",
    "Stock_A_Vider", "Remise_Suggérée", "Gain_Tresorerie_Estime",
    "Strategie", "Justification", "IA_Utilisee", "Modele_IA", "Score_IA",
    "Raison_IA", "Generated_At",
]
_HARD_SUBSTITUTE_FAMILIES = {"camera", "camera_analog", "camera_ip", "recorder", "recorder_analog", "recorder_ip", "display"}