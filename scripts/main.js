/**
 * main.js : script "point d'entrée" de notre application web M2Droit (SAE 3.01 - 3.03).
 * S'appuie sur les fonctions proposées par les autres scripts (network, storage, vizDataPreprocessor, visualisations)
 * et organise l'orchestration globale de l'application.
 * Composant : Orchestrator
 */

// garantie de ne pas polluer l'espace de noms de notre environnement javascript par l'encapsulation de tout notre script dans l'exécution d'une fonction anonyme
(function () {

  /* ==========================================================================
     Section 1 : Traitement des statistiques de salaires (Démonstration ECharts)
     ========================================================================== */

  function creerMoyennesSalairesParAnneeRegionDiscipline() {
    const { storage } = window.MAINAPP;
    const stats = storage.get('stats', false);
    if (!stats || !stats.insertionsPro) return;

    const quadrupletsBruts = stats.insertionsPro
      .filter(({ salaire }) => salaire && salaire.netMedianTempsPlein)
      .map(({ identifiants, relations, salaire }) => [
        identifiants.anneeCollecte,
        relations.regionId,
        relations.discIds,
        salaire.netMedianTempsPlein
      ])
      .flatMap(([annee, regionId, discIds, salaire]) => (discIds || []).map((discId) => [annee, regionId, discId, salaire]));

    const dicoQuadruplets = quadrupletsBruts.reduce((dico, [annee, regionId, discId, salaire]) => {
      const key = `${annee}-${regionId}-${discId}`;
      const entree = dico[key];
      if (entree) {
        entree.sommeSalaires += salaire;
        entree.nbSalaires += 1;
      } else {
        dico[key] = {
          annee,
          regionId,
          discId,
          sommeSalaires: salaire,
          nbSalaires: 1
        };
      }
      return dico;
    }, {});

    const quadruplets = Object.values(dicoQuadruplets).map(({ annee, regionId, discId, sommeSalaires, nbSalaires }) => [
      annee,
      regionId,
      discId,
      Math.round(sommeSalaires / nbSalaires)
    ]);

    storage.set('salairesAnneeRegDisc', quadruplets);
  }

  function updateVisualisations({ updateSalaireHeatmap = false, updateSalaireLines = false }) {
    const { viz, storage, vizDataPreprocessor } = window.MAINAPP;
    const salaires = storage.get('salairesAnneeRegDisc', false);
    const regions = storage.get('regionsById', false);
    const disciplines = storage.get('disicplinesById', false);

    if (!salaires || !regions || !disciplines) return;

    if (updateSalaireHeatmap) {
      const { regionNoms, disciplineNoms, salaires: triplets } = vizDataPreprocessor.prepareDataForSalaireHeatmap(
        salaires,
        regions,
        disciplines
      );
      viz.updateSalaireHeatmapTitle(regionNoms.length, disciplineNoms.length);
      viz.updateSalaireHeatmapData(regionNoms, disciplineNoms, triplets);
    }
    if (updateSalaireLines) {
      const { legendes, annees, series, vizName } = vizDataPreprocessor.prepareDataForSalaireLines(
        salaires,
        regions,
        disciplines,
        storage.get('selectedDisciplineId', false),
        storage.get('selectedRegionId', false)
      );
      viz.updateSalaireLinesTitle(vizName);
      viz.updateSalaireLinesData(legendes, annees, series);
    }
  }

  function onSelectDisciplineByNom(disciplineNom) {
    const { storage } = window.MAINAPP;
    const disciplines = storage.get('disicplinesById', false);
    if (!disciplines) return;

    const discipline = Object.values(disciplines).find(({ nom }) => nom === disciplineNom);
    if (discipline) {
      storage.set('selectedRegionId', null);
      storage.set('selectedDisciplineId', discipline.id);
      updateVisualisations({ updateSalaireLines: true });
    }
  }

  function onSelectRegionByNom(regionNom) {
    const { storage } = window.MAINAPP;
    const regions = storage.get('regionsById', false);
    if (!regions) return;

    const region = Object.values(regions).find(({ nom }) => nom === regionNom);
    if (region) {
      storage.set('selectedRegionId', region.id);
      storage.set('selectedDisciplineId', null);
      updateVisualisations({ updateSalaireLines: true });
    }
  }

  /* ==========================================================================
     Section 2 : Gestion de l'Interface Catalogue M2Droit (HTML / CSS / JS)
     ========================================================================== */

  /**
   * Génère le code HTML d'une carte de Master (fonction partagée avec carte.html, voir scripts/cards.js)
   * @param {Object} master - Formation regroupée (vizDataPreprocessor.grouperParcoursParFormation)
   * @returns {string} Markup HTML de l'élément article
   */
  function renderMasterCard(master) {
    return window.MAINAPP.cards.renderMasterCard(master);
  }

  // État d'affichage du catalogue et pagination (4 lignes de 3 masters = 12 par page)
  var hasClickedShowAll = false;
  var isFormationsLoaded = false;
  var ITEMS_PER_PAGE = 12;
  var currentFormations = [];
  var currentPage = 1;

  // Clé de sessionStorage de l'état du catalogue (filtres, "tous les masters", page) :
  // permet de retrouver ses résultats en revenant de la page détail master.html
  var CATALOGUE_STATE_KEY = 'm2droit.catalogue';

  // Filtres du bandeau de recherche (ids des champs dans index.html)
  var FILTER_IDS = {
    ville: 'filter-ville',
    mention: 'filter-mention',
    formationPrecedente: 'filter-formation-precedente'
  };

  // Valeurs de filtres restaurées en attente : les listes déroulantes ne sont remplies qu'après le chargement des données
  var pendingFilterValues = null;

  // Formations précédentes ayant reçu au moins une proposition d'admission, par IFC (chargé après les formations)
  var filieresAdmisesByIfc = null;

  /**
   * Lit les valeurs courantes des filtres
   * @returns {{ville: string, mention: string, formationPrecedente: string}}
   */
  function getFilterValues() {
    var valeurs = {};
    Object.keys(FILTER_IDS).forEach(function (cle) {
      var el = document.getElementById(FILTER_IDS[cle]);
      valeurs[cle] = el ? el.value : '';
    });
    return valeurs;
  }

  /**
   * Modifie les valeurs des filtres (une valeur absente des options d'une liste déroulante est ignorée par le navigateur)
   * @param {Object} valeurs - { ville, mention, formationPrecedente }
   */
  function setFilterValues(valeurs) {
    Object.keys(FILTER_IDS).forEach(function (cle) {
      var el = document.getElementById(FILTER_IDS[cle]);
      if (el) el.value = (valeurs && valeurs[cle]) || '';
    });
  }

  /**
   * Indique si au moins un filtre est renseigné
   * @param {Object} valeurs - résultat de getFilterValues()
   * @returns {boolean}
   */
  function hasActiveFilter(valeurs) {
    return Boolean(valeurs.ville.trim() || valeurs.mention || valeurs.formationPrecedente);
  }

  /**
   * Normalise un texte pour la recherche : minuscules, sans accents, tirets et espaces unifiés
   * (ex. "Saint-Étienne" et "saint etienne" correspondent). "Saint"/"Sainte" deviennent "st"/"ste",
   * comme dans les noms de villes de l'API ("ST DENIS").
   * @param {string} texte
   * @returns {string}
   */
  function normaliserTexte(texte) {
    return String(texte || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[-'’\s]+/g, ' ')
      .replace(/\bsainte\b/g, 'ste')
      .replace(/\bsaint\b/g, 'st')
      .trim();
  }

  /**
   * Remplit une liste déroulante de filtre et l'active
   * @param {string} id - id du <select>
   * @param {Array<{value: string, label: string}>} options
   */
  function remplirSelect(id, options) {
    var select = document.getElementById(id);
    if (!select) return;
    var premiere = select.options[0];
    select.innerHTML = '';
    if (premiere) select.appendChild(premiere);
    options.forEach(function (opt) {
      var option = document.createElement('option');
      option.value = opt.value;
      option.textContent = opt.label;
      select.appendChild(option);
    });
    select.disabled = false;
  }

  /**
   * Mémorise l'état courant du catalogue (filtres saisis, clic sur "Afficher tous les masters", page affichée)
   */
  function saveCatalogueState() {
    var { storage } = window.MAINAPP;
    // Tant que des valeurs restaurées attendent leurs options, ce sont elles qui comptent
    var valeurs = pendingFilterValues || getFilterValues();
    storage.setSession(CATALOGUE_STATE_KEY, {
      ville: valeurs.ville,
      mention: valeurs.mention,
      formationPrecedente: valeurs.formationPrecedente,
      showAll: hasClickedShowAll,
      page: currentPage
    });
  }

  /**
   * Restaure l'état du catalogue mémorisé (valeurs des filtres et clic sur "Afficher tous les masters").
   * La ville est remise tout de suite ; les listes déroulantes le seront une fois leurs options chargées.
   * @returns {number|null} page à réafficher, ou null s'il n'y a rien à restaurer
   */
  function restoreCatalogueState() {
    var { storage } = window.MAINAPP;
    var state = storage.getSession(CATALOGUE_STATE_KEY);
    if (!state) return null;

    var valeurs = {
      ville: state.ville || '',
      mention: state.mention || '',
      formationPrecedente: state.formationPrecedente || ''
    };
    var villeInput = document.getElementById(FILTER_IDS.ville);
    if (villeInput) villeInput.value = valeurs.ville;
    if (valeurs.mention || valeurs.formationPrecedente) {
      pendingFilterValues = valeurs;
    }
    hasClickedShowAll = Boolean(state.showAll);

    return (hasClickedShowAll || hasActiveFilter(valeurs)) ? (state.page || 1) : null;
  }

  /**
   * Masque et vide le conteneur de pagination
   */
  function hidePagination() {
    var paginationEl = document.getElementById('pagination-container');
    if (paginationEl) {
      paginationEl.style.display = 'none';
      paginationEl.innerHTML = '';
    }
  }

  /**
   * Construit la liste des numéros de page à afficher (avec ellipses si beaucoup de pages)
   * @param {number} page - Page courante
   * @param {number} totalPages - Nombre total de pages
   * @returns {Array<number|string>}
   */
  function buildPageNumbers(page, totalPages) {
    if (totalPages <= 7) {
      var pages = [];
      for (var i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
      return pages;
    }

    var result = [1];
    if (page > 3) {
      result.push('...');
    }

    var start = Math.max(2, page - 1);
    var end = Math.min(totalPages - 1, page + 1);
    for (var j = start; j <= end; j++) {
      result.push(j);
    }

    if (page < totalPages - 2) {
      result.push('...');
    }
    result.push(totalPages);
    return result;
  }

  /**
   * Affiche les boutons de pagination sous la grille des masters
   * @param {number} totalItems - Nombre total de masters dans la liste courante
   * @param {number} page - Page courante (1-based)
   * @param {number} totalPages - Nombre total de pages
   */
  function renderPagination(totalItems, page, totalPages) {
    var paginationEl = document.getElementById('pagination-container');
    if (!paginationEl) return;

    if (totalPages <= 1) {
      hidePagination();
      return;
    }

    var items = buildPageNumbers(page, totalPages);
    var html = '<div class="pagination-controls">';

    html += '<button type="button" class="pagination-btn" data-page="' + (page - 1) + '"' + (page <= 1 ? ' disabled' : '') + ' aria-label="Page précédente">Précédent</button>';

    items.forEach(function (item) {
      if (item === '...') {
        html += '<span class="pagination-ellipsis" aria-hidden="true">…</span>';
      } else {
        var isActive = item === page;
        html += '<button type="button" class="pagination-btn' + (isActive ? ' active' : '') + '" data-page="' + item + '"' + (isActive ? ' aria-current="page"' : '') + '>' + item + '</button>';
      }
    });

    html += '<button type="button" class="pagination-btn" data-page="' + (page + 1) + '"' + (page >= totalPages ? ' disabled' : '') + ' aria-label="Page suivante">Suivant</button>';
    html += '</div>';
    html += '<div class="pagination-info">Page ' + page + ' sur ' + totalPages + ' (' + totalItems + ' masters)</div>';

    paginationEl.innerHTML = html;
    paginationEl.style.display = 'flex';

    paginationEl.querySelectorAll('.pagination-btn[data-page]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (btn.disabled) return;
        var targetPage = parseInt(btn.dataset.page, 10);
        if (!isNaN(targetPage) && targetPage !== currentPage) {
          renderCatalogue(currentFormations, targetPage);
          var catalogueEl = document.getElementById('catalogue');
          if (catalogueEl) {
            catalogueEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }
      });
    });
  }

  /**
   * Affiche à côté du titre du catalogue le nombre de masters correspondant à la recherche (toutes pages confondues)
   * @param {number|null} total - nombre de masters, ou null pour masquer le compteur (aucune liste affichée)
   */
  function updateCatalogueCount(total) {
    var countEl = document.getElementById('catalogue-count');
    if (!countEl) return;
    if (total === null) {
      countEl.hidden = true;
      countEl.textContent = '';
      return;
    }
    countEl.textContent = total.toLocaleString('fr-FR') + (total > 1 ? ' masters' : ' master');
    countEl.hidden = false;
  }

  /**
   * Affiche l'état initial (ou de chargement) sans montrer les cartes
   * @param {boolean} isLoading - True si un chargement API est en cours
   */
  /**
   * Affiche ou masque la section des graphiques (#promos) : masquée seulement au clic sur « Rechercher », réaffichée sur l'écran d'invite
   * @param {boolean} visible
   */
  function afficherGraphiques(visible) {
    var section = document.getElementById('promos');
    if (!section) return;
    section.hidden = !visible;
    // Un graphique ECharts créé pendant que la section était masquée a une taille nulle : on le redimensionne
    if (visible && typeof echarts !== 'undefined') {
      ['promos-chart', 'top-scpo-chart'].forEach(function (id) {
        var el = document.getElementById(id);
        var chart = el && echarts.getInstanceByDom(el);
        if (chart) chart.resize();
      });
    }
  }

  /**
   * Affiche ou masque la section « Tous les masters » (#catalogue), cachée tant qu'aucun résultat n'est affiché
   * @param {boolean} visible
   */
  function afficherCatalogue(visible) {
    var catalogue = document.getElementById('catalogue');
    if (catalogue) catalogue.hidden = !visible;
  }

  function renderInitialPrompt(isLoading) {
    const gridEl = document.getElementById('masters-grid');
    if (!gridEl) return;

    hidePagination();
    updateCatalogueCount(null);
    afficherGraphiques(true);
    afficherCatalogue(false);

    if (isLoading) {
      gridEl.innerHTML = `
        <div id="loading-indicator" style="grid-column: 1 / -1; text-align: center; padding: 40px;">
          <p style="color: #695a50; font-family: var(--font-body);">Chargement des masters depuis l'API...</p>
        </div>
      `;
    } else {
      currentPage = 1;
      saveCatalogueState();
      gridEl.innerHTML = `
        <div id="loading-indicator" class="no-results" style="display: block;">
          <h3>Découvrez les Masters de droit</h3>
          <p>Utilisez les filtres ci-dessus ou cliquez sur « Afficher tous les masters » pour afficher les formations.</p>
        </div>
      `;
    }
  }

  /**
   * Affiche une page de formations (4 lignes de 3 masters = 12 max) dans la grille
   * @param {Array<Object>} formations
   * @param {number} [page=1] - Numéro de page à afficher
   */
  function renderCatalogue(formations, page) {
    const gridEl = document.getElementById('masters-grid');
    if (!gridEl) return;

    currentFormations = Array.isArray(formations) ? formations : [];
    updateCatalogueCount(currentFormations.length);
    afficherCatalogue(true);

    // HTML du bloc "aucun résultat"
    const noResultsHtml = `
      <div id="no-results" class="no-results" style="display: none;">
        <h3>Aucun Master ne correspond à votre recherche</h3>
        <p>Essayez d'élargir vos critères ou de réinitialiser la recherche.</p>
        <button type="button" class="btn-all-masters" id="btn-reset-empty">
          Réinitialiser les filtres
        </button>
      </div>
    `;

    if (currentFormations.length === 0) {
      hidePagination();
      gridEl.innerHTML = noResultsHtml;
      const emptyResetBtn = document.getElementById('btn-reset-empty');
      if (emptyResetBtn) {
        emptyResetBtn.addEventListener('click', function () {
          document.getElementById('btn-all-masters')?.click();
        });
      }
      const nr = document.getElementById('no-results');
      if (nr) nr.style.display = 'block';
      currentPage = 1;
      saveCatalogueState();
      return;
    }

    var totalPages = Math.max(1, Math.ceil(currentFormations.length / ITEMS_PER_PAGE));
    currentPage = Math.min(Math.max(1, page || 1), totalPages);

    var startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    var pageFormations = currentFormations.slice(startIndex, startIndex + ITEMS_PER_PAGE);

    gridEl.innerHTML = pageFormations.map(renderMasterCard).join('') + noResultsHtml;

    // Logo indisponible sur Mon Master : revenir à l'image par défaut de la maquette
    gridEl.querySelectorAll('.card-logo-etab').forEach(function (img) {
      img.addEventListener('error', function () {
        img.classList.remove('card-logo-etab');
        img.alt = '';
        img.src = 'assets/card-placeholder.svg';
      }, { once: true });
    });

    var emptyResetBtn = document.getElementById('btn-reset-empty');
    if (emptyResetBtn) {
      emptyResetBtn.addEventListener('click', function () {
        document.getElementById('btn-all-masters')?.click();
      });
    }

    renderPagination(currentFormations.length, currentPage, totalPages);
    saveCatalogueState();
  }

  /**
   * Applique les filtres de recherche (Ville, Mention, Formation précédente)
   * @param {number} [page=1] - Page à afficher (appelé comme écouteur d'événement, l'argument est un Event : page 1)
   */
  function applyFilters(page) {
    var targetPage = typeof page === 'number' ? page : 1;
    const { storage } = window.MAINAPP;

    const valeurs = getFilterValues();
    const villeQuery = normaliserTexte(valeurs.ville);

    // Ne pas afficher toutes les cartes si aucun filtre n'est actif et que "Afficher tous les masters" n'a pas été cliqué
    if (!hasActiveFilter(valeurs) && !hasClickedShowAll) {
      renderInitialPrompt(false);
      return;
    }

    if (!isFormationsLoaded) {
      renderInitialPrompt(true);
      return;
    }

    // Une carte par formation : on filtre les formations regroupées (parcours fusionnés)
    const allFormations = storage.get('formationsGroupees', false) || [];

    const filtered = allFormations.filter(function (f) {
      // Filtre Ville (texte libre, sans tenir compte des accents ni des majuscules)
      if (villeQuery && !normaliserTexte(f.ville).includes(villeQuery)) return false;

      // Filtre Mention (valeur exacte)
      if (valeurs.mention && f.mention !== valeurs.mention) return false;

      // Filtre Formation précédente : au moins un parcours du master a fait une proposition d'admission
      // à des candidats venant de cette formation
      if (valeurs.formationPrecedente) {
        const correspond = filieresAdmisesByIfc && f.ifcs.some(function (ifc) {
          const filieres = filieresAdmisesByIfc[ifc];
          return filieres && filieres.includes(valeurs.formationPrecedente);
        });
        if (!correspond) return false;
      }

      return true;
    });

    renderCatalogue(filtered, targetPage);
  }

  /* ==========================================================================
     Section 3 : Modals
     ========================================================================== */

  /**
   * Ferme une modal en retirant la classe active
   * @param {HTMLElement} modalEl - Élément DOM de la modal
   */
  function closeModal(modalEl) {
    if (modalEl) {
      modalEl.classList.remove('active');
    }
  }

  /* ==========================================================================
     Section 4 : Fonction principale et initialisation
     ========================================================================== */

  /**
   * Retour depuis la page détail : replacer l'utilisateur sur les résultats
   * @param {number|null} restoredPage - page restaurée (null si rien à restaurer)
   */
  function scrollVersResultatsRestaures(restoredPage) {
    if (restoredPage && window.location.hash === '#catalogue') {
      var catalogueEl = document.getElementById('catalogue');
      if (catalogueEl) catalogueEl.scrollIntoView();
    }
  }

  /**
   * Affiche le diagramme en anneau "Typologie des masters par taille de promo"
   * @param {Object} reponse - réponse de network.loadCandidaturesExperience() (bloc "general" : nombre de places)
   */
  function afficherTypologiePromos(reponse) {
    var { vizDataPreprocessor, viz } = window.MAINAPP;
    var chartEl = document.getElementById('promos-chart');
    if (!chartEl) return;
    var data = vizDataPreprocessor.prepareDataForTypologiePromos(reponse);
    if (data.total === 0 || typeof echarts === 'undefined') {
      chartEl.innerHTML = '<p class="promos-message">Statistiques indisponibles pour le moment.</p>';
      return;
    }
    chartEl.innerHTML = '';
    viz.createTypologiePromos(chartEl, data);
  }

  /**
   * Affiche le top 10 des parcours de sciences politiques ayant reçu le plus de candidatures
   * @param {Object} reponse - réponse de network.loadCandidaturesExperience() (bloc "general" : nombre de candidats)
   */
  function afficherTopSciencesPolitiques(reponse) {
    var { vizDataPreprocessor, viz, storage } = window.MAINAPP;
    var chartEl = document.getElementById('top-scpo-chart');
    if (!chartEl) return;
    var formations = storage.get('formations', false) || [];
    var top = vizDataPreprocessor.prepareDataForTopParcours(formations, reponse, 'Sciences politiques', 10);
    if (top.length === 0 || typeof echarts === 'undefined') {
      chartEl.innerHTML = '<p class="promos-message">Statistiques indisponibles pour le moment.</p>';
      return;
    }
    chartEl.innerHTML = '';
    viz.createTopParcours(chartEl, top);
  }

  /**
   * Charge le détail des candidatures par formation précédente pour toutes les formations,
   * puis remplit et active le filtre "Formation précédente"
   * @param {Array<Object>} formations - formations normalisées
   * @param {number|null} restoredPage - page restaurée, pour réafficher les résultats si ce filtre était actif
   */
  function chargerFormationsPrecedentes(formations, restoredPage) {
    var { network, vizDataPreprocessor } = window.MAINAPP;
    var select = document.getElementById(FILTER_IDS.formationPrecedente);

    network.loadCandidaturesExperience(formations.map(function (f) { return f.ifc; }))
      .then(function (reponse) {
        filieresAdmisesByIfc = vizDataPreprocessor.buildFilieresAdmisesByIfc(reponse);
        afficherTypologiePromos(reponse);
        afficherTopSciencesPolitiques(reponse);
        remplirSelect(FILTER_IDS.formationPrecedente, vizDataPreprocessor.FILIERES_PRECEDENTES.map(function (f) {
          return { value: f.cle, label: f.libelle };
        }));
        console.log('[M2Droit] Formations précédentes chargées pour ' + Object.keys(filieresAdmisesByIfc).length + ' formations.');

        // Valeurs restaurées en attente de ce filtre : les appliquer maintenant
        if (pendingFilterValues) {
          setFilterValues(pendingFilterValues);
          pendingFilterValues = null;
          applyFilters(restoredPage || 1);
          scrollVersResultatsRestaures(restoredPage);
        }
      })
      .catch(function (err) {
        console.error('[M2Droit] Erreur chargement formations précédentes :', err);
        ['promos-chart', 'top-scpo-chart'].forEach(function (id) {
          var el = document.getElementById(id);
          if (el) el.innerHTML = '<p class="promos-message">Statistiques indisponibles pour le moment.</p>';
        });
        if (select) {
          select.options[0].textContent = 'Indisponible';
        }
        // Afficher quand même les résultats restaurés, sans ce filtre
        if (pendingFilterValues) {
          pendingFilterValues.formationPrecedente = '';
          setFilterValues(pendingFilterValues);
          pendingFilterValues = null;
          applyFilters(restoredPage || 1);
        }
      });
  }

  /**
   * Fonction main() : point d'entrée de l'application
   * Charge les données de référence, puis les formations depuis l'API,
   * les normalise et les affiche dans le catalogue.
   */
  function main() {
    var { network, storage, vizDataPreprocessor } = window.MAINAPP;

    console.log('[M2Droit] Démarrage de l\'application...');

    // 0. Restaurer les filtres / la page si l'utilisateur revient de la page détail d'un master
    var restoredPage = restoreCatalogueState();

    // 1. Charger les entités de référence (académies, régions, disciplines, etc.)
    network.loadEntities()
      .then(function (entities) {
        // Stocker les référentiels en mémoire
        storage.set('academiesById', entities.academiesById);
        storage.set('regionsById', entities.regionsById);
        storage.set('secteursDiscById', entities.secteursDiscById);
        storage.set('disicplinesById', entities.disicplinesById);
        storage.set('etablissementsByUai', entities.etablissementsByUai);
        storage.set('mentionsById', entities.mentionsById);

        console.log('[M2Droit] Référentiels chargés avec succès.');

        // 2. Charger toutes les formations de droit
        return network.loadFormations({ q: 'droit' });
      })
      .then(function (rawFormations) {
        console.log('[M2Droit] ' + rawFormations.length + ' formations reçues de l\'API.');

        // 3. Normaliser chaque formation via le vizDataPreprocessor
        var formations = rawFormations
          .map(function (item) { return vizDataPreprocessor.formatFormationItem(item); })
          .filter(function (f) { return f !== null; });

        // 4. Stocker les formations normalisées (un élément par parcours), puis regroupées par formation
        // (mention + établissement + ville) pour afficher une seule carte par formation
        storage.set('formations', formations);
        var formationsGroupees = vizDataPreprocessor.grouperParcoursParFormation(formations);
        storage.set('formationsGroupees', formationsGroupees);
        isFormationsLoaded = true;

        console.log('[M2Droit] ' + formations.length + ' parcours regroupés en ' + formationsGroupees.length + ' formations.');

        // 5. Remplir la liste des mentions à partir des formations chargées
        var mentions = Array.from(new Set(formations.map(function (f) { return f.mention; })))
          .sort(function (a, b) { return a.localeCompare(b, 'fr'); });
        remplirSelect(FILTER_IDS.mention, mentions.map(function (m) { return { value: m, label: m }; }));

        // Suggestions du champ Ville
        var datalist = document.getElementById('villes-list');
        if (datalist) {
          Array.from(new Set(formations.map(function (f) { return f.ville; })))
            .filter(function (v) { return v && v !== 'Ville non renseignée'; })
            .sort(function (a, b) { return a.localeCompare(b, 'fr'); })
            .forEach(function (v) {
              var option = document.createElement('option');
              option.value = v;
              datalist.appendChild(option);
            });
        }

        // 6. Charger en arrière-plan les formations précédentes des admis (filtre "Formation précédente")
        chargerFormationsPrecedentes(formations, restoredPage);

        // 7. Ne pas afficher toutes les cartes directement :
        // afficher uniquement si l'utilisateur a cliqué sur "Afficher tous les masters", saisi un filtre
        // (y compris pendant le chargement) ou revient de la page détail avec des résultats affichés.
        // Une formation précédente restaurée attend son chargement (voir chargerFormationsPrecedentes).
        if (pendingFilterValues && !pendingFilterValues.formationPrecedente) {
          setFilterValues(pendingFilterValues);
          pendingFilterValues = null;
        }
        if (!pendingFilterValues && (hasClickedShowAll || hasActiveFilter(getFilterValues()))) {
          applyFilters(restoredPage || 1);
          scrollVersResultatsRestaures(restoredPage);
        }
      })
      .catch(function (err) {
        console.error('[M2Droit] Erreur lors du chargement :', err);
        var currentLoadingEl = document.getElementById('loading-indicator');
        if (currentLoadingEl) {
          currentLoadingEl.innerHTML = '<p style="color:#790101;">Erreur de chargement des données. Vérifiez votre connexion et rechargez la page.</p>';
        }
      });

    // ---- Mise en place des écouteurs d'événements ----

    // Formulaire de recherche : soumission
    var searchForm = document.getElementById('search-form');
    if (searchForm) {
      searchForm.addEventListener('submit', function (e) {
        e.preventDefault();
        applyFilters();
        // Seul le bouton « Rechercher » masque les graphiques (si des résultats sont affichés)
        var catalogue = document.getElementById('catalogue');
        if (catalogue && !catalogue.hidden) afficherGraphiques(false);
      });
    }

    // Bouton "Afficher tous les masters" : réinitialiser les filtres et afficher toutes les cartes
    var btnAllMasters = document.getElementById('btn-all-masters');
    if (btnAllMasters) {
      btnAllMasters.addEventListener('click', function () {
        hasClickedShowAll = true;

        // Réinitialiser les champs
        pendingFilterValues = null;
        setFilterValues({});

        // Si le chargement API est encore en cours, afficher l'indicateur de chargement
        if (!isFormationsLoaded) {
          renderInitialPrompt(true);
          return;
        }

        // Afficher la première page des formations (regroupées)
        var formations = storage.get('formationsGroupees', false) || [];
        renderCatalogue(formations, 1);
      });
    }

    // Les filtres ne lancent pas de recherche en temps réel : les résultats s'affichent au clic sur « Rechercher » (submit)

    // Modal RGPD : ouverture / fermeture
    var rgpdLink = document.getElementById('rgpd-link');
    var rgpdModal = document.getElementById('rgpd-modal');
    var rgpdCloseBtn = document.getElementById('rgpd-close-btn');
    if (rgpdLink && rgpdModal) {
      rgpdLink.addEventListener('click', function (e) {
        e.preventDefault();
        rgpdModal.classList.add('active');
      });
    }
    if (rgpdCloseBtn) {
      rgpdCloseBtn.addEventListener('click', function () {
        closeModal(rgpdModal);
      });
    }
    if (rgpdModal) {
      rgpdModal.addEventListener('click', function (e) {
        if (e.target === rgpdModal) {
          closeModal(rgpdModal);
        }
      });
    }

    // Fermeture des modals avec la touche Escape
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (rgpdModal) closeModal(rgpdModal);
      }
    });

    // Navigation lisse pour les ancres
    document.querySelectorAll('.nav-link').forEach(function (link) {
      link.addEventListener('click', function (e) {
        var href = link.getAttribute('href');
        if (href && href.startsWith('#')) {
          e.preventDefault();
          var target = document.querySelector(href);
          if (target) {
            target.scrollIntoView({ behavior: 'smooth' });
          }
        }
      });
    });
  }

  /* ==========================================================================
     Section 5 : Bootstrap — démarrage de l'application au chargement du DOM
     ========================================================================== */

  document.addEventListener('DOMContentLoaded', main);

}());
