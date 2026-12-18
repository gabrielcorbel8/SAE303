/**
 * storage.js : script chargé de fournir toutes les fonctions de base de gestion des données de l'application.
 * Composant : App Storage Manager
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
  // Création dans MAINAPP de l'objet dédié à la gestion des données
  window.MAINAPP.storage = {};

  // Objet contenant l'ensemble des données gérées par système de clé-valeur
  const MEMORY_STORAGE = {};

  /**
   * Récupère une valeur associée à une clé. Par défaut, lève une exception si la clé est absente
   * @param {*} key clé
   * @param {boolean} error_if_absent lève une erreur si la clé est absente, retourne null sinon (défaut: true)
   * @param {*} defaultValue valeur par défaut si la clé est absente et error_if_absent est false
   * @returns {*} valeur associée à la clé, null (ou defaultValue) si la clé est absente et si error_if_absent est false
   */
  window.MAINAPP.storage.get = function (key, error_if_absent = true, defaultValue = null) {
    if (!key) {
      throw new Error('Clé manquante.');
    }
    if (key in MEMORY_STORAGE) {
      return MEMORY_STORAGE[key];
    }
    if (error_if_absent) {
      throw new Error(`Données absente pour la clé "${key}"`);
    }
    return defaultValue;
  };

  /**
   * Enregistre une valeur associée à une clé. Si la clé est déjà présente, écrase la valeur
   * @param {*} key clé
   * @param {*} value valeur
   */
  window.MAINAPP.storage.set = function (key, value) {
    if (!key) {
      throw new Error('Clé manquante.');
    }
    MEMORY_STORAGE[key] = value;
  };

  /*
  Stockage de session (sessionStorage du navigateur) : contrairement au stockage mémoire, il survit au changement de page
  (ex. : aller sur master.html puis revenir au catalogue) et disparaît à la fermeture de l'onglet.
  Les valeurs sont sérialisées en JSON. Les erreurs (navigation privée, quota...) sont ignorées sans bloquer l'application.
  */

  /**
   * Enregistre une valeur dans le stockage de session
   * @param {string} key clé
   * @param {*} value valeur sérialisable en JSON
   */
  window.MAINAPP.storage.setSession = function (key, value) {
    if (!key) {
      throw new Error('Clé manquante.');
    }
    try {
      window.sessionStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      // Stockage de session indisponible : on continue sans
    }
  };

  /**
   * Récupère une valeur du stockage de session
   * @param {string} key clé
   * @param {*} defaultValue valeur retournée si la clé est absente ou illisible (défaut : null)
   * @returns {*} la valeur désérialisée, ou defaultValue
   */
  window.MAINAPP.storage.getSession = function (key, defaultValue = null) {
    if (!key) {
      throw new Error('Clé manquante.');
    }
    try {
      const brut = window.sessionStorage.getItem(key);
      return brut === null ? defaultValue : JSON.parse(brut);
    } catch (e) {
      return defaultValue;
    }
  };
}());
