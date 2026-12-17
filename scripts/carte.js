/**
 * Point d'entrée de carte.html (carte des masters)
 * Charge les formations, les regroupe par formation et affiche leurs cartes dans la liste #carte-liste.
 * La carte interactive (#carte-map, ECharts) affiche un pointeur par ville : un clic sur un pointeur
 * n'affiche que les masters de cette ville (afficherFormations), « Voir tous les masters » ou un clic
 * ailleurs sur la carte réaffiche la liste complète (afficherTout).
 */
(function () {
  window.MAINAPP = window.MAINAPP || {};
  window.MAINAPP.carte = {};

  /**
   * Affiche un message à la place de la liste des masters
   * @param {string} texte
   */
  function afficherMessage(texte) {
    var liste = document.getElementById('carte-liste');
    if (!liste) return;
    liste.innerHTML = '';
    var p = document.createElement('p');
    p.className = 'carte-liste-message';
    p.textContent = texte;
    liste.appendChild(p);
  }

  // Carte ECharts ({ chart, selectionner }) une fois créée
  var carteInteractive = null;

  /**
   * Met à jour le compteur au-dessus de la liste, l'aide et le bouton « Voir tous les masters »
   * @param {number} nb
   * @param {string} [lieu] - nom de la ville choisie sur la carte (absent : liste complète)
   */
  function afficherCompteur(nb, lieu) {
    var compteur = document.getElementById('carte-count');
    if (compteur) compteur.textContent = nb + (nb > 1 ? ' masters' : ' master') + (lieu ? ' à ' + lieu : '');
    var reset = document.getElementById('carte-reset');
    if (reset) reset.hidden = !lieu;
    var aide = document.getElementById('carte-aide');
    if (aide) aide.hidden = Boolean(lieu);
  }

  /**
   * Affiche les cartes d'une liste de formations regroupées
   * @param {Array<Object>} formations - formations regroupées (vizDataPreprocessor.grouperParcoursParFormation)
   * @param {string} [lieu] - nom de la ville choisie sur la carte, affiché dans le compteur
   */
  window.MAINAPP.carte.afficherFormations = function (formations, lieu) {
    var liste = document.getElementById('carte-liste');
    if (!liste) return;
    afficherCompteur(formations.length, lieu);
    if (formations.length === 0) {
      afficherMessage('Aucun master à cet endroit.');
      return;
    }
    liste.innerHTML = formations.map(window.MAINAPP.cards.renderMasterCard).join('');
    liste.scrollTop = 0;
  };

  /**
   * Réaffiche toutes les formations chargées
   */
  window.MAINAPP.carte.afficherTout = function () {
    window.MAINAPP.carte.afficherFormations(window.MAINAPP.storage.get('formationsGroupees', false) || []);
  };

  /**
   * Affiche un message à la place de la carte (chargement, erreur)
   * @param {string} texte
   */
  function afficherMessageCarte(texte) {
    var conteneur = document.getElementById('carte-map');
    if (!conteneur) return;
    conteneur.innerHTML = '';
    var p = document.createElement('p');
    p.className = 'carte-map-message';
    p.textContent = texte;
    conteneur.appendChild(p);
  }

  /**
   * Crée la carte interactive : un pointeur par ville, le clic filtre la liste des masters
   * @param {Array<Object>} formationsGroupees
   * @param {Object} carteFrance - GeoJSON des régions
   */
  function initCarte(formationsGroupees, carteFrance) {
    var conteneur = document.getElementById('carte-map');
    if (!conteneur) return;
    var donnees = window.MAINAPP.vizDataPreprocessor.prepareDataForCarte(formationsGroupees, carteFrance);
    if (donnees.nbSansPosition > 0) {
      console.info('[M2Droit] ' + donnees.nbSansPosition + ' formation(s) sans position sur la carte (visibles dans la liste complète).');
    }

    conteneur.innerHTML = ''; // retire le message de chargement avant de dessiner la carte
    carteInteractive = window.MAINAPP.viz.createCarteMasters(conteneur, carteFrance, donnees.points, function (point) {
      if (point) {
        window.MAINAPP.carte.afficherFormations(point.formations, point.nom);
      } else {
        window.MAINAPP.carte.afficherTout();
      }
    });

    // Boutons « + », « − » et retour à la vue de départ, superposés à la carte
    var zoom = document.getElementById('carte-zoom');
    if (zoom) {
      document.getElementById('carte-zoom-plus').addEventListener('click', function () { carteInteractive.zoomer(1.5); });
      document.getElementById('carte-zoom-moins').addEventListener('click', function () { carteInteractive.zoomer(1 / 1.5); });
      document.getElementById('carte-zoom-reset').addEventListener('click', function () { carteInteractive.recentrer(); });
      zoom.hidden = false;
    }

    var reset = document.getElementById('carte-reset');
    if (reset) {
      reset.addEventListener('click', function () {
        carteInteractive.selectionner(null);
        window.MAINAPP.carte.afficherTout();
      });
    }
  }

  /**
   * Ouverture / fermeture de la modal RGPD (même comportement que sur les autres pages)
   */
  function initRgpd() {
    var rgpdLink = document.getElementById('rgpd-link');
    var rgpdModal = document.getElementById('rgpd-modal');
    var rgpdCloseBtn = document.getElementById('rgpd-close-btn');
    if (!rgpdLink || !rgpdModal) return;

    rgpdLink.addEventListener('click', function (e) {
      e.preventDefault();
      rgpdModal.classList.add('active');
    });
    if (rgpdCloseBtn) {
      rgpdCloseBtn.addEventListener('click', function () {
        rgpdModal.classList.remove('active');
      });
    }
    rgpdModal.addEventListener('click', function (e) {
      if (e.target === rgpdModal) rgpdModal.classList.remove('active');
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') rgpdModal.classList.remove('active');
    });
  }

  function main() {
    var { network, storage, vizDataPreprocessor } = window.MAINAPP;
    initRgpd();

    // Le fond de carte se charge en parallèle des formations
    var cartePrete = network.loadCarteFrance();

    var formationsPretes = network.loadFormations({ q: 'droit' })
      .then(function (rawFormations) {
        var formations = rawFormations
          .map(function (item) { return vizDataPreprocessor.formatFormationItem(item); })
          .filter(function (f) { return f !== null; });
        // Villes et coordonnées mal déduites par l'API (ex. "VERS" pour des parcours lyonnais) remplacées avant le regroupement
        formations = vizDataPreprocessor.corrigerLocalisations(formations);
        storage.set('formations', formations);

        // Une carte par formation (parcours regroupés), triées par ville puis par mention
        var formationsGroupees = vizDataPreprocessor.grouperParcoursParFormation(formations)
          .sort(function (a, b) {
            return (a.ville || '').localeCompare(b.ville || '', 'fr')
              || (a.mention || '').localeCompare(b.mention || '', 'fr');
          });
        storage.set('formationsGroupees', formationsGroupees);

        window.MAINAPP.carte.afficherTout();
        return formationsGroupees;
      });

    formationsPretes.catch(function (err) {
      console.error('[M2Droit] Erreur lors du chargement des masters :', err);
      afficherMessage('Erreur de chargement des données. Vérifiez votre connexion et rechargez la page.');
    });

    Promise.all([formationsPretes, cartePrete])
      .then(function (resultats) {
        initCarte(resultats[0], resultats[1]);
      })
      .catch(function (err) {
        console.error('[M2Droit] Erreur lors du chargement de la carte :', err);
        afficherMessageCarte('La carte n\'a pas pu être chargée.');
      });
  }

  document.addEventListener('DOMContentLoaded', main);
}());
