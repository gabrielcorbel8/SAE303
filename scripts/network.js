/**
 * network.js : script chargé de fournir toutes les fonctions de base de récupération des données. 
 * Il n'y a donc qu'ici que nous ferons appel à l'API fetch.
 * 
 * Conforme à la spécification technique SAE 3.01 - 3.03 :
 * "Intégration de l'API REST « À la découverte du Master »"
 * URL de base : https://la-lab4ce.univ-lemans.fr/masters-stats
 */

// garantie de ne pas polluer l'espace de noms de notre environnement javascript par l'encapsulation de tout notre script dans l'exécution d'une fonction anonyme
(function () {
  /*
  Comme notre code-source est séparé en différents fichiers, nous rassemblons toutes nos fonctions ou autres données qui doivent être accessibles d'un script à l'autre
  dans une structure (un objet) global nommé MAINAPP. Dans chaque script, nous la créons si elle n'existe pas, puis nous y déclarerons nos fonctions 
  */
  if (!window.MAINAPP) {
    // Création de MAINAPP
    window.MAINAPP = {};
  }
  // Création dans MAINAPP de l'objet dédié à la gestion des données réseau
  window.MAINAPP.network = {};

  /*
  Fonctions et données "privées" : on ne les exporte pas directement dans MAINAPP, elles n'ont pas pour vocation d'être appelées depuis d'autres scripts
  */
  const BASE_API_URL = 'https://la-lab4ce.univ-lemans.fr/masters-stats/api/rest';

  /**
   * Recherche des formations selon des critères textuels
   * Endpoint : GET /api/rest/formations?q={query}&full-details=1
   * @param {Object} criteres - Critères de recherche { q: string }
   * @returns {Promise<Array>} Liste des formations
   */
  function loadFormations(criteres) {
    const params = new URLSearchParams();
    if (criteres && criteres.q) {
      params.set('q', criteres.q);
    }
    params.set('full-details', '1');
    return fetch(`${BASE_API_URL}/formations?${params.toString()}`)
      .then((reponse) => {
        if (!reponse.ok) {
          throw new Error(`Erreur serveur lors du chargement des formations (code ${reponse.status}).`);
        }
        return reponse.json();
      })
      .then((formations) => {
        // L'API retourne un tableau de formations
        return Array.isArray(formations) ? formations : [];
      });
  }

  /**
   * Récupère les détails d'une formation spécifique par son IFC
   * Endpoint : GET /api/rest/formations/{ifc}?full-details=1
   * @param {string} ifc - Identifiant IFC de la formation
   * @returns {Promise<Object>} Détails de la formation
   */
  function loadFormationByIfc(ifc) {
    return fetch(`${BASE_API_URL}/formations/${encodeURIComponent(ifc)}?full-details=1`)
      .then((reponse) => {
        // IFC inconnu de l'API : formation introuvable
        if (reponse.status === 404) {
          return null;
        }
        if (!reponse.ok) {
          throw new Error(`Erreur serveur lors du chargement de la formation ${ifc} (code ${reponse.status}).`);
        }
        return reponse.json();
      })
      .then((data) => {
        // L'API retourne parfois un objet, parfois un tableau avec un seul élément (null si introuvable)
        return Array.isArray(data) ? data[0] : data;
      });
  }

  /**
   * Recherche de statistiques de candidatures via POST /api/rest/stats/search
   * @param {Object} filters - Filtres de recherche (ex: { formationIfcs: [ifc] })
   * @param {Object} harvest - Données à récolter (ex: { typeStats: 'candidatures' })
   * @returns {Promise<Object>} Résultat des statistiques
   */
  function requestStats(filters, harvest) {
    return fetch(`${BASE_API_URL}/stats/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filters: filters || {}, harvest: harvest || {} })
    })
      .then((reponse) => {
        if (!reponse.ok) {
          throw new Error(`Erreur serveur lors de la recherche de statistiques (code ${reponse.status}).`);
        }
        return reponse.json();
      });
  }


  /*
   Fonctions et données "publiques" : exportées dans MAINAPP.network
   */

  // Exportation des chargeurs individuels
  window.MAINAPP.network.loadFormations = loadFormations;
  window.MAINAPP.network.loadFormationByIfc = loadFormationByIfc;

  /**
   * Récupère les candidatures de plusieurs formations avec les chiffres globaux ("general")
   * et le détail par formation précédente des candidats ("experience"), en une requête.
   * Utilisé pour un master (master.html) et pour toutes les formations à la fois (accueil, ~1,4 Mo).
   * Le filtre attendu par l'API est "formationIfcs" (un filtre "ifcs" est ignoré et renvoie toutes les formations),
   * et typeStats: 'candidatures' évite de recevoir les milliers d'entrées d'insertion professionnelle.
   * @param {Array<string>} ifcs - Identifiants IFC des formations
   * @returns {Promise<Object>} Réponse de l'API ({ candidatures: [{ identifiants, general, experience }] })
   */
  window.MAINAPP.network.loadCandidaturesDetailleesByIfcs = function (ifcs) {
    return requestStats(
      { formationIfcs: ifcs },
      { typeStats: 'candidatures', candidatureDetails: ['general', 'experience'] }
    );
  };

  /**
   * Charge le fond de carte des régions françaises (GeoJSON local, propriété "nom" pour le nom de chaque région).
   * @returns {Promise<Object>} FeatureCollection GeoJSON
   */
  window.MAINAPP.network.loadCarteFrance = function () {
    return fetch('assets/data/franceRegions.json')
      .then((reponse) => {
        if (!reponse.ok) {
          throw new Error(`Erreur de récupération de la carte (code ${reponse.status}).`);
        }
        return reponse.json();
      });
  };

  /**
   * Construit l'URL du logo d'un établissement sur Mon Master (image PNG, utilisable directement dans un <img>).
   * @param {string} uai - Code UAI de l'établissement
   * @returns {string|null} URL du logo, ou null si l'UAI est absent
   */
  window.MAINAPP.network.getLogoUrl = function (uai) {
    return uai ? `https://monmaster.gouv.fr/api/logo/${encodeURIComponent(uai)}` : null;
  };

}());
