/**
 * visDataPreprocessor.js : script chargé de fournir toutes les fonctions de préparation des données pour les visualisations
 * et le mapping de données selon le référentiel SAE 3.01 - 3.03.
 * Composant : Data viz preprocessor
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
  window.MAINAPP.vizDataPreprocessor = {};

  /**
   * Formations précédentes des candidats, telles que nommées dans le bloc "experience" des candidatures de l'API
   * (attention : la clé des non-inscrits est "noninscrit", en minuscules)
   */
  const FILIERES_PRECEDENTES = [
    { cle: 'lg3', libelle: 'Licence générale (L3)' },
    { cle: 'lp3', libelle: 'Licence professionnelle (LP)' },
    { cle: 'master', libelle: 'Master' },
    { cle: 'autre', libelle: 'Autre formation' },
    { cle: 'noninscrit', libelle: 'Non inscrit l\'année précédente' }
  ];
  window.MAINAPP.vizDataPreprocessor.FILIERES_PRECEDENTES = FILIERES_PRECEDENTES;

  /**
   * Tailles de promo (nombre de places "capacite") utilisées par le diagramme de l'accueil
   */
  const TAILLES_PROMO = [
    { cle: 'grande', libelle: 'Grandes promos (plus de 25 places)', min: 26, max: Infinity },
    { cle: 'moyenne', libelle: 'Promos moyennes (16 à 25 places)', min: 16, max: 25 },
    { cle: 'petite', libelle: 'Petites promos (15 places ou moins)', min: 1, max: 15 }
  ];

  /**
   * Compte les formations (un IFC = une promo) par taille de promo, d'après le nombre de places
   * de l'année de collecte la plus récente. Les formations sans nombre de places sont ignorées.
   * @param {Object} reponse - Réponse de network.loadCandidaturesExperience() (bloc "general" requis)
   * @returns {Object} { total, categories: [{ cle, libelle, nb }] }
   */
  window.MAINAPP.vizDataPreprocessor.prepareDataForTypologiePromos = function (reponse) {
    const categories = TAILLES_PROMO.map(({ cle, libelle }) => ({ cle, libelle, nb: 0 }));
    if (!reponse || !Array.isArray(reponse.candidatures)) return { total: 0, categories };

    // Une seule ligne par formation : la plus récente
    const plusRecente = {};
    reponse.candidatures.forEach((c) => {
      const ifc = c.identifiants && c.identifiants.formationIfc;
      if (!ifc) return;
      if (!plusRecente[ifc] || c.identifiants.anneeCollecte > plusRecente[ifc].identifiants.anneeCollecte) {
        plusRecente[ifc] = c;
      }
    });

    Object.values(plusRecente).forEach((c) => {
      const places = c.general && c.general.capacite;
      if (!places) return;
      const index = TAILLES_PROMO.findIndex(({ min, max }) => places >= min && places <= max);
      if (index >= 0) categories[index].nb += 1;
    });

    return { total: categories.reduce((t, c) => t + c.nb, 0), categories };
  };

  /**
   * Classe les parcours d'un secteur disciplinaire par nombre de candidats (année de collecte la plus récente)
   * @param {Array<Object>} formations - formations normalisées (formatFormationItem), un élément par parcours
   * @param {Object} reponse - Réponse de network.loadCandidaturesExperience() (bloc "general" requis)
   * @param {string} secteur - secteur disciplinaire retenu (ex. 'Sciences politiques')
   * @param {number} [limite=10] - nombre de parcours à garder
   * @returns {Array<Object>} [{ ifc, parcours, mention, etablissement, ville, candidats, places }] du plus demandé au moins demandé
   */
  window.MAINAPP.vizDataPreprocessor.prepareDataForTopParcours = function (formations, reponse, secteur, limite = 10) {
    if (!Array.isArray(formations) || !reponse || !Array.isArray(reponse.candidatures)) return [];

    const plusRecente = {};
    reponse.candidatures.forEach((c) => {
      const ifc = c.identifiants && c.identifiants.formationIfc;
      if (!ifc) return;
      if (!plusRecente[ifc] || c.identifiants.anneeCollecte > plusRecente[ifc].identifiants.anneeCollecte) {
        plusRecente[ifc] = c;
      }
    });

    return formations
      .filter((f) => f.secteurDisciplinaire === secteur && plusRecente[f.ifc] && plusRecente[f.ifc].general)
      .map((f) => ({
        ifc: f.ifc,
        parcours: f.parcours || f.mention,
        mention: f.mention,
        etablissement: f.eta_nom,
        ville: f.ville,
        candidats: plusRecente[f.ifc].general.nb || 0,
        places: plusRecente[f.ifc].general.capacite || 0
      }))
      .sort((a, b) => b.candidats - a.candidats)
      .slice(0, limite);
  };

  /**
   * Construit, pour chaque formation, la liste des formations précédentes dont les candidats
   * ont reçu au moins une proposition d'admission (année de collecte la plus récente).
   * @param {Object} reponse - Réponse de network.loadCandidaturesExperience()
   * @returns {Object} dictionnaire { ifc: ['lg3', 'master', ...] }
   */
  window.MAINAPP.vizDataPreprocessor.buildFilieresAdmisesByIfc = function (reponse) {
    if (!reponse || !Array.isArray(reponse.candidatures)) {
      return {};
    }
    const plusRecenteByIfc = reponse.candidatures.reduce((dico, c) => {
      const ifc = c.identifiants && c.identifiants.formationIfc;
      if (!ifc) return dico;
      const entree = dico[ifc];
      if (!entree || c.identifiants.anneeCollecte > entree.identifiants.anneeCollecte) {
        dico[ifc] = c;
      }
      return dico;
    }, {});

    return Object.fromEntries(Object.entries(plusRecenteByIfc).map(([ifc, c]) => {
      const exp = c.experience || {};
      const filieres = FILIERES_PRECEDENTES
        .map(({ cle }) => cle)
        .filter((cle) => exp[cle] && exp[cle].prop > 0);
      return [ifc, filieres];
    }));
  };

  /**
   * Prépare les données pour la visualisation en carte de chaleur des salaires nets moyens temps plein par discipline et par région.
   * Retourne un tableau de noms de régions (regionNoms), un tableau de noms de disciplines (disciplineNoms), et un tableau de triplets [indexDiscipline, indexRegion, salaire].
   * @param {Array} salairesAnneeRegDisc tableau de quadruplets [annee, regionId, discId, moyenne salaire]
   * @param {Object} regionsById dictionnaire de régions par région id
   * @param {Object} disicplinesById dictionnaire de disciplines par discipline id
   * @returns {Object} {regionNoms, disciplineNoms, salaires}
   */
  window.MAINAPP.vizDataPreprocessor.prepareDataForSalaireHeatmap = function(salairesAnneeRegDisc, regionsById, disicplinesById) {
    if (!salairesAnneeRegDisc || !regionsById || !disicplinesById) {
      return { regionNoms: [], disciplineNoms: [], salaires: [] };
    }

    const regionNoms = Object.values(regionsById).map(({ nom }) => nom);
    const disciplineNoms = Object.values(disicplinesById).map(({ nom }) => nom);
    const indexRegionById = Object.values(regionsById).reduce((dico, { id }, idx) => {
      dico[id] = idx;
      return dico;
    }, {});
    const indexDisciplineById = Object.values(disicplinesById).reduce((dico, { id }, idx) => {
      dico[id] = idx;
      return dico;
    }, {});

    const dicoTriplets = salairesAnneeRegDisc.reduce((dico, [annee, regionId, discId, salaireMoyen]) => {
      const key = `${regionId}-${discId}`;
      const entree = dico[key];
      if (entree) {
        if (annee > entree.annee) {
          entree.annee = annee;
          entree.salaire = salaireMoyen;
        }
      } else {
        dico[key] = {
          regionId,
          discId,
          annee,
          salaire: salaireMoyen
        };
      }
      return dico;
    }, {});

    const tripletsSalaires = Object.values(dicoTriplets)
      .filter(({ regionId, discId }) => indexRegionById[regionId] !== undefined && indexDisciplineById[discId] !== undefined)
      .map(({ regionId, discId, salaire }) => [
        indexRegionById[regionId],
        indexDisciplineById[discId],
        salaire
      ]);

    return {
      regionNoms,
      disciplineNoms,
      salaires: tripletsSalaires,
    };
  };

  /**
   * Prépare les données pour la visualisation en lignes de l'évolution dans le temps des salaires par région pour une discipline donnée,
   * ou par discipline pour une région donnée.
   * @param {Array} salairesAnneeRegDisc tableau de quadruplets [annee, regionId, discId, moyenne salaire]
   * @param {Object} regionsById dictionnaire de régions par région id
   * @param {Object} disicplinesById dictionnaire de disciplines par discipline id
   * @param {number|null} selectedDisciplineId id de la discipline sélectionnée
   * @param {number|null} selectedRegionId id de la région sélectionnée
   * @returns {Object} {legendes, annees, series, vizName}
   */
  window.MAINAPP.vizDataPreprocessor.prepareDataForSalaireLines = function(salairesAnneeRegDisc, regionsById, disicplinesById, selectedDisciplineId=null, selectedRegionId=null) {
    if (selectedDisciplineId == null && selectedRegionId == null) {
      throw new Error("Impossible de préparer les données pour la visu lines si ni une discipline ni une région n'est sélectionnée");
    }
    if (selectedDisciplineId != null && selectedRegionId != null) {
      throw new Error("Impossible de préparer les données pour la visu lines si une discipline et une région sont toutes les deux sélectionnées");
    }

    if (selectedDisciplineId !== null) {
      const salairesFiltres = salairesAnneeRegDisc.filter(([, , disciplineId]) => disciplineId === selectedDisciplineId);

      const legendes = Array.from(new Set(salairesFiltres.map(([, regionId]) => regionId)))
        .filter((regionId) => regionsById[regionId])
        .map((regionId) => regionsById[regionId].nom)
        .sort((rNom1, rNom2) => rNom1.localeCompare(rNom2));

      const anneesConcernees = Array.from(new Set(salairesFiltres.map(([annee]) => annee))).sort((a1, a2) => a1 - a2);
      const anneesIdxByAnnee = Object.fromEntries(anneesConcernees.map((annee, idx) => [annee, idx]));

      const seriesByIdRegion = salairesFiltres.reduce((dico, [annee, regionId, , salaire]) => {
        if (!regionsById[regionId]) return dico;
        let entree = dico[regionId];
        if (!entree) {
          entree = {
            nom: regionsById[regionId].nom,
            salaires: Array(anneesConcernees.length).fill(null),
          };
          dico[regionId] = entree;
        }
        const anneeIdx = anneesIdxByAnnee[annee];
        entree.salaires[anneeIdx] = salaire;
        return dico;
      }, {});

      const discName = disicplinesById[selectedDisciplineId] ? disicplinesById[selectedDisciplineId].nom : `ID ${selectedDisciplineId}`;
      return {
        legendes,
        annees: anneesConcernees,
        series: Object.values(seriesByIdRegion),
        vizName: `discipline ${discName}`,
      };
    } else {
      const salairesFiltres = salairesAnneeRegDisc.filter(([, regionId]) => regionId === selectedRegionId);

      const legendes = Array.from(new Set(salairesFiltres.map(([, , disciplineId]) => disciplineId)))
        .filter((disciplineId) => disicplinesById[disciplineId])
        .map((disciplineId) => disicplinesById[disciplineId].nom)
        .sort((rNom1, rNom2) => rNom1.localeCompare(rNom2));

      const anneesConcernees = Array.from(new Set(salairesFiltres.map(([annee]) => annee))).sort((a1, a2) => a1 - a2);
      const anneesIdxByAnnee = Object.fromEntries(anneesConcernees.map((annee, idx) => [annee, idx]));

      const seriesByIdDiscipline = salairesFiltres.reduce((dico, [annee, , disciplineId, salaire]) => {
        if (!disicplinesById[disciplineId]) return dico;
        let entree = dico[disciplineId];
        if (!entree) {
          entree = {
            nom: disicplinesById[disciplineId].nom,
            salaires: Array(anneesConcernees.length).fill(null),
          };
          dico[disciplineId] = entree;
        }
        const anneeIdx = anneesIdxByAnnee[annee];
        entree.salaires[anneeIdx] = salaire;
        return dico;
      }, {});

      const regName = regionsById[selectedRegionId] ? regionsById[selectedRegionId].nom : `ID ${selectedRegionId}`;
      return {
        legendes,
        annees: anneesConcernees,
        series: Object.values(seriesByIdDiscipline),
        vizName: `région ${regName}`,
      };
    }
  };

  /**
   * Mapping exact d'une formation selon le Référentiel de Données (Spécification SAE 3.01-3.03, page 3)
   * Transforme un objet JSON issu de GET /api/rest/formations ou GET /api/rest/formations/{ifc}
   * vers les champs normés du référentiel projet.
   * @param {Object} item - Objet formation brut retourné par l'API
   * @returns {Object} Objet normalisé selon le référentiel projet
   */
  window.MAINAPP.vizDataPreprocessor.formatFormationItem = function (item) {
    if (!item) return null;

    const isAlternance = Boolean(item.alternance);

    return {
      ifc: item.ifc || '',
      eta_uai: item.etabUai || '',
      eta_nom: item.etablissement || 'Établissement non renseigné',
      region: item.region || 'Région non renseignée',
      acad: item.academie || 'Académie non renseignée',
      ville: item.ville || 'Ville non renseignée',
      mention: item.mention || 'Intitulé de la mention',
      parcours: item.parcours || '',
      discipline: item.discipline || 'Discipline non renseignée',
      secteurDisciplinaire: item.secteur_disciplinaire || item.secteurDisciplinaire || 'Nom du secteur disciplinaire',
      sectDiscId: item.sectDiscId || null,
      alternance: isAlternance,
      alternanceLabel: isAlternance ? 'Avec alternance' : 'Sans alternance',
      code_postal: item.code_postal || '',
      dept: item.dept || '',
      lieux: item.lieux || '',
      latitude: item.latitude || null,
      longitude: item.longitude || null,
      // Données externes hors API gérées séparément (règle 4 du document)
      logo: 'assets/card-placeholder.svg',
      volume_horaire: item.volume_horaire || 'Non précisé',
      prix_annee: item.prix_annee || (isAlternance ? 'Prise en charge entreprise / OPCO' : '243 € / an (Université publique)')
    };
  };

  /**
   * Traitement et mapping des statistiques de candidatures d'un Master (Spécification section 4, page 3)
   * Calcule le taux d'admission par filière d'origine :
   * formule : (experience[filiere].accept / general.accept) * 100
   * @param {Object} candidaturesResponse - Réponse de l'API POST /api/rest/stats/search pour les candidatures
   * @returns {Array<Object>} Liste des statistiques annuelles formatées
   */
  window.MAINAPP.vizDataPreprocessor.formatCandidaturesStats = function (candidaturesResponse) {
    if (!candidaturesResponse || !Array.isArray(candidaturesResponse.candidatures)) {
      return [];
    }

    const filieres = FILIERES_PRECEDENTES.map(({ cle }) => cle);
    const filieresLibelles = Object.fromEntries(FILIERES_PRECEDENTES.map(({ cle, libelle }) => [cle, libelle]));

    return candidaturesResponse.candidatures.map((c) => {
      const annee = c.identifiants ? c.identifiants.anneeCollecte : 'Inconnue';
      const ifc = c.identifiants ? c.identifiants.formationIfc : null;
      const gen = c.general || {};
      const exp = c.experience || {};

      const n_places = gen.capacite || 0;
      const n_candidats = gen.nb || 0;
      const n_classes = gen.clas || 0;
      const n_proposition_admission = gen.prop || 0;
      const totalAccept = gen.accept || 0;

      // Calcul des taux d'admission par formation précédente
      const tauxParFiliere = {};
      filieres.forEach((f) => {
        if (exp[f] && typeof exp[f].accept === 'number' && totalAccept > 0) {
          tauxParFiliere[f] = Math.round((exp[f].accept / totalAccept) * 100);
        } else {
          tauxParFiliere[f] = 0;
        }
      });

      return {
        annee,
        ifc,
        n_places,
        n_candidats,
        n_classes,
        n_proposition_admission,
        totalAccept,
        taux_admission_formation_precedente: tauxParFiliere,
        filieresLibelles,
        selectiviteTaux: n_candidats > 0 ? Math.round((n_places / n_candidats) * 100) : null
      };
    });
  };

  /**
   * Regroupe les parcours d'une même formation : l'API renvoie une entrée par parcours (un IFC chacun),
   * et plusieurs parcours partagent la même mention, le même établissement et la même ville.
   * Chaque groupe reprend les champs du premier parcours (identiques dans le groupe : mention, établissement,
   * ville, académie, région, secteur, alternance) et y ajoute la liste de ses parcours.
   * @param {Array<Object>} formations - formations normalisées (formatFormationItem)
   * @returns {Array<Object>} formations regroupées { ...champs, cle, ifcs: [], parcoursListe: [{ ifc, parcours }], nbParcours }
   */
  window.MAINAPP.vizDataPreprocessor.grouperParcoursParFormation = function (formations) {
    if (!Array.isArray(formations)) return [];

    const groupesParCle = new Map();
    formations.forEach((f) => {
      const cle = [f.mention, f.eta_uai, f.ville].join('|');
      let groupe = groupesParCle.get(cle);
      if (!groupe) {
        groupe = { ...f, cle, ifcs: [], parcoursListe: [] };
        groupesParCle.set(cle, groupe);
      }
      groupe.ifcs.push(f.ifc);
      groupe.parcoursListe.push({ ifc: f.ifc, parcours: f.parcours || 'Parcours non renseigné' });
    });

    // Ordre d'apparition conservé (Map), parcours triés par intitulé
    return Array.from(groupesParCle.values()).map((groupe) => {
      groupe.parcoursListe.sort((a, b) => a.parcours.localeCompare(b.parcours, 'fr'));
      groupe.nbParcours = groupe.ifcs.length;
      return groupe;
    });
  };

  /**
   * Additionne, année par année, les statistiques de candidatures de plusieurs parcours.
   * Attention : une même personne peut candidater à plusieurs parcours, les totaux comptent donc des candidatures.
   * @param {Array<Object>} statsFormatees - Résultat de formatCandidaturesStats() (plusieurs IFC)
   * @returns {Array<Object>} une entrée par année { annee, n_candidats, n_classes, n_proposition_admission, totalAccept, n_places }
   */
  window.MAINAPP.vizDataPreprocessor.agregerCandidaturesStats = function (statsFormatees) {
    if (!Array.isArray(statsFormatees)) return [];
    const champs = ['n_candidats', 'n_classes', 'n_proposition_admission', 'totalAccept', 'n_places'];
    const parAnnee = statsFormatees.reduce((dico, s) => {
      if (!dico[s.annee]) {
        dico[s.annee] = { annee: s.annee };
        champs.forEach((c) => { dico[s.annee][c] = 0; });
      }
      champs.forEach((c) => { dico[s.annee][c] += s[c] || 0; });
      return dico;
    }, {});
    return Object.values(parAnnee);
  };

  /**
   * Prépare les données de l'amphithéâtre des taux d'accès (page master.html) :
   * pour l'ensemble des candidats puis pour chaque formation précédente, le nombre de candidats,
   * le nombre de propositions d'admission et le taux d'accès (propositions / candidats).
   * Les chiffres des parcours demandés sont additionnés (année de collecte la plus récente).
   * @param {Object} reponse - Réponse de network.loadCandidaturesDetailleesByIfcs()
   * @param {Array<string>|null} ifcs - IFC à retenir (null : tous ceux de la réponse)
   * @returns {Object|null} { annee, filieres: [{ cle, libelle, nb, prop, taux }] } ou null si aucune donnée.
   *          La première entrée (cle 'toutes') concerne tous les candidats ; les formations sans candidat sont omises.
   */
  window.MAINAPP.vizDataPreprocessor.prepareDataForAmphitheatre = function (reponse, ifcs = null) {
    if (!reponse || !Array.isArray(reponse.candidatures)) return null;

    let lignes = reponse.candidatures.filter((c) => c.identifiants
      && (!ifcs || ifcs.includes(c.identifiants.formationIfc)));
    if (lignes.length === 0) return null;

    const annee = Math.max(...lignes.map((c) => c.identifiants.anneeCollecte));
    lignes = lignes.filter((c) => c.identifiants.anneeCollecte === annee);

    const somme = (extraire) => lignes.reduce((total, c) => {
      const bloc = extraire(c) || {};
      total.nb += bloc.nb || 0;
      total.prop += bloc.prop || 0;
      return total;
    }, { nb: 0, prop: 0 });
    const avecTaux = (entree) => ({
      ...entree,
      taux: entree.nb > 0 ? Math.round((entree.prop / entree.nb) * 100) : null
    });

    const filieres = [avecTaux({ cle: 'toutes', libelle: 'Tous les candidats', ...somme((c) => c.general) })]
      .concat(FILIERES_PRECEDENTES.map(({ cle, libelle }) =>
        avecTaux({ cle, libelle, ...somme((c) => c.experience && c.experience[cle]) })))
      .filter((f) => f.nb > 0);

    return filieres.length > 0 ? { annee, filieres } : null;
  };

  /**
   * Prépare les données de l'histogramme des candidatures d'une formation (page master.html).
   * Retient l'année de collecte la plus récente et renvoie les indicateurs dans l'ordre de l'entonnoir de recrutement.
   * @param {Array<Object>} statsFormatees - Résultat de formatCandidaturesStats()
   * @returns {Object|null} { annee, categories, valeurs, n_places, tauxAcces } ou null si aucune donnée
   */
  window.MAINAPP.vizDataPreprocessor.prepareDataForCandidaturesHistogram = function (statsFormatees) {
    if (!Array.isArray(statsFormatees) || statsFormatees.length === 0) {
      return null;
    }

    // Année la plus récente
    const derniere = statsFormatees.reduce((plusRecente, s) => (s.annee > plusRecente.annee ? s : plusRecente));

    return {
      annee: derniere.annee,
      categories: ['Candidats', 'Classés', "Propositions d'admission", 'Admissions acceptées', 'Places'],
      valeurs: [
        derniere.n_candidats,
        derniere.n_classes,
        derniere.n_proposition_admission,
        derniere.totalAccept,
        derniere.n_places
      ],
      n_places: derniere.n_places,
      // Part des candidats ayant reçu une proposition d'admission
      tauxAcces: derniere.n_candidats > 0
        ? Math.round((derniere.n_proposition_admission / derniere.n_candidats) * 100)
        : null
    };
  };

  /**
   * Traitement et mapping des statistiques d'insertion professionnelle (Spécification section 3.B et 4)
   * @param {Object} insertionProResponse - Réponse de l'API POST /api/rest/stats/search pour l'insertion pro
   * @returns {Array<Object>} Liste des statistiques d'insertion pro formatées
   */
  window.MAINAPP.vizDataPreprocessor.formatInsertionProStats = function (insertionProResponse) {
    if (!insertionProResponse || !Array.isArray(insertionProResponse.insertionsPro)) {
      return [];
    }

    return insertionProResponse.insertionsPro.map((ins) => {
      const annee = ins.identifiants ? ins.identifiants.anneeCollecte : null;
      const salaireMedian = ins.salaire ? ins.salaire.netMedianTempsPlein : null;
      const tauxEmploi = ins.emplois ? ins.emplois.tauxInsertion : null;
      const partCadre = ins.emplois ? ins.emplois.partCadre : null;

      return {
        annee,
        salaireNetMedian: salaireMedian,
        tauxInsertion: tauxEmploi,
        partCadre: partCadre,
        donneesBrutes: ins
      };
    });
  };


  /*
   * --- Carte des masters (carte.html) ---
   */

  /**
   * Régions d'outre-mer déplacées à gauche de la métropole sur la carte (même réglage que la démo du cours).
   * Clé : nom de la région dans le GeoJSON ; left / top : longitude / latitude du coin de la zone d'arrivée ; width : largeur en degrés.
   */
  const ZONES_OUTRE_MER = {
    Guyane: { left: -7.834939110760255, top: 48.1885808164957, width: 1 },
    Guadeloupe: { left: -7.834939110760255, top: 46, width: 2 },
    Martinique: { left: -7.834939110760255, top: 44, width: 1 },
    Mayotte: { left: -7.834939110760255, top: 42, width: 1 },
    'La Réunion': { left: -7.834939110760255, top: 40, width: 1 }
  };
  window.MAINAPP.vizDataPreprocessor.ZONES_OUTRE_MER = ZONES_OUTRE_MER;

  // Rectangle englobant la France métropolitaine (Corse comprise), en degrés
  const METROPOLE = { minLng: -5.5, maxLng: 10, minLat: 41, maxLat: 51.5 };

  /**
   * Rectangle englobant d'une géométrie GeoJSON (Polygon ou MultiPolygon)
   * @param {Object} geometrie
   * @returns {{x: number, y: number, width: number, height: number}} x : longitude min, y : latitude min
   */
  function rectangleEnglobant(geometrie) {
    let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
    const parcourir = (c) => {
      if (typeof c[0] === 'number') {
        minX = Math.min(minX, c[0]); maxX = Math.max(maxX, c[0]);
        minY = Math.min(minY, c[1]); maxY = Math.max(maxY, c[1]);
      } else {
        c.forEach(parcourir);
      }
    };
    parcourir(geometrie.coordinates);
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
  }

  /**
   * Pour chaque région d'outre-mer : son rectangle réel et le rectangle où ECharts la redessine
   * (même calcul qu'echarts.registerMap avec des "specialAreas" : la hauteur suit les proportions de la région).
   * @param {Object} carteFrance - GeoJSON des régions
   * @returns {Array<{depart: Object, arrivee: Object}>}
   */
  function zonesDeplacees(carteFrance) {
    return carteFrance.features
      .filter((f) => ZONES_OUTRE_MER[f.properties.nom])
      .map((f) => {
        const depart = rectangleEnglobant(f.geometry);
        const zone = ZONES_OUTRE_MER[f.properties.nom];
        const arrivee = {
          x: zone.left,
          y: zone.top,
          width: zone.width,
          height: zone.width / (depart.width / depart.height)
        };
        return { depart, arrivee };
      });
  }

  /**
   * Place un point [longitude, latitude] sur la carte : inchangé en métropole, déplacé comme sa région en outre-mer,
   * null s'il n'est sur aucune zone dessinée (coordonnées absentes ou erronées, collectivité absente du fond de carte).
   */
  function placerSurCarte(lng, lat, zones) {
    if (typeof lng !== 'number' || typeof lat !== 'number') return null;
    if (lng >= METROPOLE.minLng && lng <= METROPOLE.maxLng && lat >= METROPOLE.minLat && lat <= METROPOLE.maxLat) {
      return [lng, lat];
    }
    const marge = 0.05;
    const zone = zones.find(({ depart: d }) => lng >= d.x - marge && lng <= d.x + d.width + marge
      && lat >= d.y - marge && lat <= d.y + d.height + marge);
    if (!zone) return null;
    const { depart: d, arrivee: a } = zone;
    return [
      a.x + (lng - d.x) * (a.width / d.width),
      a.y + (lat - d.y) * (a.height / d.height)
    ];
  }

  // Mots laissés en minuscules dans les noms de villes (sauf en début de nom)
  const PETITS_MOTS = ['a', 'au', 'aux', 'de', 'des', 'du', 'en', 'et', 'la', 'le', 'les', 'sur', 'sous'];

  /**
   * Met en forme un nom de ville écrit en majuscules par l'API ("AIX EN PROVENCE" -> "Aix en Provence")
   * @param {string} ville
   * @returns {string}
   */
  function nomDeVille(ville) {
    return (ville || '').toLowerCase().split(/([ -])/).map((mot, i) => (
      (i > 0 && PETITS_MOTS.includes(mot)) || mot === ' ' || mot === '-'
        ? mot
        : mot.charAt(0).toUpperCase() + mot.slice(1)
    )).join('');
  }
  window.MAINAPP.vizDataPreprocessor.nomDeVille = nomDeVille;

  /*
   * Correction des localisations fournies par l'API.
   * Pour certaines formations, la ville, le code postal et les coordonnées ont été déduits d'un morceau du texte "lieux"
   * et désignent une autre commune : "VERS" (tiré de "UNIVERSITE", à Vers en Saône-et-Loire) pour des parcours de Lyon,
   * Nice ou Caen, "SAI" pour Saint-Étienne, "ST DENIS" placé dans l'Aude pour Paris 8, etc.
   * Une localisation est jugée cohérente si le département de son code postal figure parmi les codes "(dd)" du champ
   * "lieux" (ou, sans code, parmi ceux des autres formations du même établissement). Sinon, on reprend la position
   * d'une formation cohérente de la ville indiquée dans "lieux", ou à défaut celle de la table VILLES_CONNUES.
   */

  // Communes citées dans "lieux" sans aucune formation correctement localisée par l'API
  const VILLES_CONNUES = [
    { cle: 'ST DENIS', dep: '93', ville: 'SAINT-DENIS', villeAffichee: 'Saint-Denis', latitude: 48.9362, longitude: 2.3574 },
    { cle: 'ST DENIS', dep: '974', ville: 'SAINT-DENIS', villeAffichee: 'Saint-Denis (La Réunion)', latitude: -20.9017, longitude: 55.484 },
    { cle: 'ST ETIENNE', dep: '42', ville: 'SAINT-ETIENNE', villeAffichee: 'Saint-Étienne', latitude: 45.4397, longitude: 4.3872 },
    { cle: 'ST MARTIN D HERES', dep: '38', ville: "SAINT-MARTIN-D'HERES", villeAffichee: "Saint-Martin-d'Hères", latitude: 45.1672, longitude: 5.7653 },
    { cle: 'VILLENEUVE D ASCQ', dep: '59', ville: "VILLENEUVE-D'ASCQ", villeAffichee: "Villeneuve-d'Ascq", latitude: 50.6233, longitude: 3.145 },
    { cle: 'CHANGE', dep: '53', ville: 'CHANGE', villeAffichee: 'Changé', latitude: 48.0993, longitude: -0.7894 },
    { cle: 'SEGONZAC', dep: '16', ville: 'SEGONZAC', villeAffichee: 'Segonzac', latitude: 45.6167, longitude: -0.2167 },
    { cle: 'MARNE LA VALLEE', dep: '77', ville: 'MARNE-LA-VALLEE', villeAffichee: 'Marne-la-Vallée', latitude: 48.841, longitude: 2.587 },
    { cle: 'EVRY', dep: '91', ville: 'EVRY', villeAffichee: 'Évry', latitude: 48.629, longitude: 2.441 },
    { cle: 'LA ROCHELLE', dep: '17', ville: 'LA ROCHELLE', villeAffichee: 'La Rochelle', latitude: 46.1591, longitude: -1.152 }
  ];

  /**
   * Nom de lieu comparable : majuscules sans accents ni ponctuation, "SAINT" -> "ST", sans "CEDEX ..."
   * @param {string} texte
   * @returns {string}
   */
  function normaliserNomLieu(texte) {
    return (texte || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9 ]/g, ' ')
      .replace(/\bSAINTE\b/g, 'STE')
      .replace(/\bSAINT\b/g, 'ST')
      .replace(/\bCEDEX\b.*$/, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Découpe le champ "lieux" ("Faculté de Droit - LYON (69),Campus ... - NICE (06)") en { texte, code }
   * texte : commune normalisée (après le dernier " - "), code : contenu des parenthèses ("69", "2A", "EGYPTE"...) ou ''
   */
  function segmentsLieux(lieux) {
    return (lieux || '').split(',').map((morceau) => {
      const fin = morceau.split(' - ').pop();
      const m = fin.match(/^(.*?)\s*(?:\(([^)]*)\))?\s*$/);
      return { texte: normaliserNomLieu(m[1]), code: (m[2] || '').trim() };
    });
  }

  const estCodeDepartement = (code) => /^(\d{2,3}|2A|2B)$/.test(code);

  // Département d'un code postal (3 chiffres en outre-mer)
  function departementDuCodePostal(codePostal) {
    const cp = String(codePostal || '').padStart(5, '0');
    return /^9[78]/.test(cp) ? cp.slice(0, 3) : cp.slice(0, 2);
  }

  function memeDepartement(dep, code) {
    if (code === '2A' || code === '2B') return dep.startsWith('20');
    return dep.startsWith(code) || code.startsWith(dep);
  }

  const nomDansTexte = (texte, nom) => texte === nom || texte.endsWith(` ${nom}`);

  /**
   * Corrige la ville et les coordonnées des formations mal localisées par l'API (voir ci-dessus).
   * Les formations dont la position ne peut pas être retrouvée gardent leur ville, sans coordonnées (pas de pointeur).
   * @param {Array<Object>} formations - formations normalisées (formatFormationItem)
   * @returns {Array<Object>} nouvelles formations ; villeCorrigee: true quand la localisation a été remplacée
   */
  window.MAINAPP.vizDataPreprocessor.corrigerLocalisations = function (formations) {
    // Codes départements cités dans "lieux" par chaque établissement
    const departementsEtab = new Map();
    formations.forEach((f) => {
      const codes = segmentsLieux(f.lieux).map((s) => s.code).filter(estCodeDepartement);
      if (!departementsEtab.has(f.eta_uai)) departementsEtab.set(f.eta_uai, new Set());
      codes.forEach((c) => departementsEtab.get(f.eta_uai).add(c));
    });

    // 'verifiee' : département confirmé par un code de "lieux" ; 'supposee' : pas de code, la ville est citée dans "lieux"
    const evaluer = (f) => {
      if (typeof f.latitude !== 'number' || typeof f.longitude !== 'number') return null;
      const segments = segmentsLieux(f.lieux);
      const dep = departementDuCodePostal(f.code_postal);
      const codes = segments.map((s) => s.code).filter(estCodeDepartement);
      if (codes.length) return codes.some((c) => memeDepartement(dep, c)) ? 'verifiee' : null;
      const attendus = Array.from(departementsEtab.get(f.eta_uai) || []);
      if (attendus.length && !attendus.some((c) => memeDepartement(dep, c))) return null;
      return segments.some((s) => nomDansTexte(s.texte, normaliserNomLieu(f.ville))) ? 'supposee' : null;
    };
    const evaluations = new Map(formations.map((f) => [f, evaluer(f)]));

    // Positions de référence : formations vérifiées, table des villes connues, puis formations supposées
    const references = new Map();
    const ajouterReference = (ref) => {
      if (!references.has(`${ref.cle}|${ref.dep}`)) references.set(`${ref.cle}|${ref.dep}`, ref);
    };
    const versReference = (f, sure) => ({
      cle: normaliserNomLieu(f.ville), dep: departementDuCodePostal(f.code_postal),
      ville: f.ville, latitude: f.latitude, longitude: f.longitude, sure
    });
    formations.forEach((f) => { if (evaluations.get(f) === 'verifiee') ajouterReference(versReference(f, true)); });
    VILLES_CONNUES.forEach((ref) => ajouterReference({ ...ref, sure: true }));
    formations.forEach((f) => { if (evaluations.get(f) === 'supposee') ajouterReference(versReference(f, false)); });
    const referencesSures = Array.from(references.values()).filter((r) => r.sure);

    const remplacer = (f, ref) => ({
      ...f,
      ville: ref.ville,
      villeAffichee: ref.villeAffichee,
      latitude: ref.latitude,
      longitude: ref.longitude,
      villeCorrigee: true
    });

    return formations.map((f) => {
      const evaluation = evaluations.get(f);
      if (evaluation === 'verifiee') return f;
      if (evaluation === 'supposee') {
        // Une position sûre de même nom à plus d'1° (ex. La Rochelle placée en Haute-Saône) l'emporte
        const memeNom = referencesSures.filter((r) => r.cle === normaliserNomLieu(f.ville));
        const proche = memeNom.some((r) => Math.hypot(r.latitude - f.latitude, r.longitude - f.longitude) < 1);
        return memeNom.length && !proche ? remplacer(f, memeNom[0]) : f;
      }
      const attendus = Array.from(departementsEtab.get(f.eta_uai) || []);
      let trouvee = null;
      segmentsLieux(f.lieux).some(({ texte, code }) => {
        if (code && !estCodeDepartement(code)) return false; // lieu à l'étranger ("EGYPTE", "MAROC"...)
        const codes = code ? [code] : attendus;
        const candidates = Array.from(references.values()).filter((r) => nomDansTexte(texte, r.cle)
          && (codes.length === 0 || codes.some((c) => memeDepartement(r.dep, c))));
        if (candidates.length) trouvee = candidates.reduce((a, b) => (b.cle.length > a.cle.length ? b : a));
        return Boolean(trouvee);
      });
      if (!trouvee) return { ...f, latitude: null, longitude: null };
      return remplacer(f, trouvee);
    });
  };

  /**
   * Prépare les pointeurs de la carte : un pointeur par ville, avec les formations (regroupées) qui s'y trouvent.
   * Les formations sans position utilisable n'ont pas de pointeur (elles restent dans la liste complète).
   * @param {Array<Object>} formationsGroupees - résultat de grouperParcoursParFormation()
   * @param {Object} carteFrance - GeoJSON des régions (pour placer les villes d'outre-mer)
   * @returns {{points: Array<{ville: string (identifiant du pointeur), nom: string, coord: Array<number>, formations: Array<Object>}>, nbSansPosition: number}}
   *          points triés du nord au sud (les pointeurs du sud, plus bas à l'écran, sont dessinés par-dessus)
   */
  window.MAINAPP.vizDataPreprocessor.prepareDataForCarte = function (formationsGroupees, carteFrance) {
    const zones = zonesDeplacees(carteFrance);
    const parVille = new Map(); // nom de ville -> pointeurs de ce nom
    let nbSansPosition = 0;

    formationsGroupees.forEach((f) => {
      const coord = placerSurCarte(f.longitude, f.latitude, zones);
      if (!coord) {
        nbSansPosition += 1;
        return;
      }
      // Un pointeur par ville ; deux communes homonymes éloignées de plus d'1° (Saint-Denis 93 / La Réunion)
      // gardent chacune le leur
      if (!parVille.has(f.ville)) parVille.set(f.ville, []);
      const homonymes = parVille.get(f.ville);
      let point = homonymes.find((p) => Math.hypot(p.coord[0] - coord[0], p.coord[1] - coord[1]) < 1);
      if (!point) {
        point = { ville: `${f.ville}|${homonymes.length}`, nom: f.villeAffichee || nomDeVille(f.ville), coord, formations: [] };
        homonymes.push(point);
      }
      point.formations.push(f);
    });

    const points = Array.from(parVille.values()).flat().sort((a, b) => b.coord[1] - a.coord[1]);
    return { points, nbSansPosition };
  };

}());
