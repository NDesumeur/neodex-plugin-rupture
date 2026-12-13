// 0.10 : quatre dieux de plus. Thalassa (la Marée) trempe, Ghéra (la Pierre) fait tomber des éclats et protège,
// Haïma (le Sang) fait saigner et soigne, Chronia (le Temps) ralentit, répète et rembobine.
// Les données (GODS4, BLESS4) vont dans data.js ; les effets (makeGods2) sont appelés par sim.js aux mêmes endroits que ceux des quatre premiers dieux.
export const GODS4 = {
  thalassa: { nom: 'Thalassa', titre: 'Thalassa, la Marée', color: '#3ab8e0', txt: 'les statues trempées ralentissent et partent plus loin' },
  ghera: { nom: 'Ghéra', titre: 'Ghéra, la Pierre', color: '#c8a070', txt: 'des éclats de roche tombent, une armure de pierre arrête les coups' },
  haima: { nom: 'Haïma', titre: 'Haïma, le Sang', color: '#e0304a', txt: 'les statues saignent, tes coups te soignent' },
  chronia: { nom: 'Chronia', titre: 'Chronia, le Temps', color: '#e8d890', txt: 'les statues ralentissent, des coups reviennent, un coup mortel s\'efface' },
};
const B = (god, nom, txt, v, o = {}) => ({ god, nom, txt, v, ...o });
export const BLESS4 = {
  // ---- Thalassa, la Marée : les statues trempées sont plus lentes et partent plus loin quand on les frappe
  tha_frappe: B('thalassa', 'Lame d\'écume', 'Tes coups trempent les statues {v} s : elles ralentissent et sont repoussées plus loin.', [2, 3, 4, 5], { slot: 'atk' }),
  tha_bouclier: B('thalassa', 'Vague', 'Ta capacité spéciale lance une vague devant toi : {v} dégâts, elle trempe et repousse tout.', [14, 20, 26, 32], { slot: 'spc' }),
  tha_esquive: B('thalassa', 'Pas de l\'onde', 'Ton esquive éclabousse les statues autour : {v} dégâts, et elles sont trempées.', [6, 9, 12, 15], { slot: 'dodge' }),
  tha_parade: B('thalassa', 'Jet de la source', 'Une parade parfaite lance un jet d\'eau sur la statue : {v} dégâts, elle est trempée et repoussée loin.', [10, 15, 20, 25], { slot: 'parry' }),
  tha_ressac: B('thalassa', 'Ressac', 'Les statues trempées prennent {v} % de dégâts en plus.', [10, 15, 20, 25]),
  tha_courant: B('thalassa', 'Courant', 'Toutes les 5 s en combat, une vague part de toi : {v} dégâts autour, et tout est trempé.', [10, 14, 18, 22]),
  tha_gerbe: B('thalassa', 'Gerbe', 'Une statue trempée qui se brise éclate en gerbe : {v} dégâts autour, et les autres sont trempées.', [8, 12, 16, 20]),
  tha_source: B('thalassa', 'Source', 'Dans les bassins, tu ne ralentis plus et tu récupères {v} point(s) de vie par seconde.', [1, 1, 2, 2]),
  tha_lourd: B('thalassa', 'Déferlante', 'Tes coups lourds trempent toutes les statues proches et font {v} dégâts de plus autour.', [6, 9, 12, 15]),
  tha_raz: B('thalassa', 'Raz-de-marée', 'Légendaire : toutes les 8 s, une grande vague traverse toute la salle : {v} dégâts, tout est trempé.', [14, 20, 27, 34], { leg: true }),
  tha_meta: B('thalassa', 'Enfant de la mer', 'Métamorphose : tous tes coups trempent, et les statues trempées prennent {v} % de dégâts en plus. Tu ne peux plus parer.', [30, 30, 30, 30], { meta: true }),
  // ---- Ghéra, la Pierre : des éclats qui tombent, une armure de pierre qui arrête un coup
  ghe_frappe: B('ghera', 'Main de roche', 'Chaque coup a {v} % de chances de faire tomber un éclat de roche sur la statue : 14 dégâts autour.', [15, 22, 30, 38], { slot: 'atk' }),
  ghe_bouclier: B('ghera', 'Éboulement', 'Ta capacité spéciale fait tomber trois rochers devant toi : {v} dégâts chacun.', [18, 26, 34, 42], { slot: 'spc' }),
  ghe_esquive: B('ghera', 'Pierre lâchée', 'Ton esquive laisse un rocher qui éclate peu après : {v} dégâts autour.', [10, 15, 20, 25], { slot: 'dodge' }),
  ghe_parade: B('ghera', 'Carapace', 'Une parade parfaite te couvre de pierre : l\'armure arrête le prochain coup (jusqu\'à {v}).', [1, 1, 2, 2], { slot: 'parry' }),
  ghe_peau: B('ghera', 'Peau de granit', 'Tu reçois {v} % de dégâts en moins.', [5, 8, 11, 14]),
  ghe_socle: B('ghera', 'Socle', 'Après une seconde sans bouger, tes coups font {v} % de dégâts en plus.', [15, 22, 30, 38]),
  ghe_eboulis: B('ghera', 'Éboulis', 'Une statue brisée fait tomber des éclats : {v} dégâts autour.', [8, 12, 16, 20]),
  ghe_rempart: B('ghera', 'Rempart', 'Au début de chaque salle, tu es couvert de pierre : {v} coup(s) arrêté(s).', [1, 1, 2, 2]),
  ghe_masse: B('ghera', 'Poids de la montagne', 'Tes coups lourds assomment les statues {v} s.', [0.4, 0.6, 0.8, 1]),
  ghe_seisme: B('ghera', 'Séisme vivant', 'Légendaire : toutes les 6 s, le sol tremble autour de toi : {v} dégâts, les statues sont assommées.', [16, 24, 32, 40], { leg: true }),
  ghe_meta: B('ghera', 'Corps de pierre', 'Métamorphose : ton armure de pierre revient toutes les 8 s et tu reçois {v} % de dégâts en moins, mais tu cours 25 % moins vite et tu n\'esquives plus.', [25, 25, 25, 25], { meta: true }),
  // ---- Haïma, le Sang : les statues saignent (plus vite si elles bougent), le héros se soigne en frappant
  hai_frappe: B('haima', 'Lame saignante', 'Tes coups font saigner les statues : {v} dégâts par seconde pendant 4 s, deux fois plus si elles bougent.', [3, 4, 5, 6], { slot: 'atk' }),
  hai_bouclier: B('haima', 'Rite du sang', 'Ta capacité spéciale fait saigner fort les statues proches ({v} par seconde) et te rend 2 points de vie pour chacune.', [6, 8, 10, 12], { slot: 'spc' }),
  hai_esquive: B('haima', 'Entaille', 'Les statues que tu frôles en esquivant saignent : {v} par seconde.', [4, 6, 8, 10], { slot: 'dodge' }),
  hai_parade: B('haima', 'Prix du sang', 'Une parade parfaite te rend {v} points de vie.', [3, 4, 5, 6], { slot: 'parry' }),
  hai_soif: B('haima', 'Soif', 'Frapper une statue qui saigne a {v} % de chances de te rendre 1 point de vie.', [15, 22, 30, 38]),
  hai_frenesie: B('haima', 'Frénésie', 'Moins tu as de vie, plus tu frappes fort : jusqu\'à {v} % de dégâts en plus.', [20, 30, 40, 50]),
  hai_pacte: B('haima', 'Pacte de sang', 'Tes coups font {v} % de dégâts en plus, mais tu perds 1 point de vie toutes les 3 s en combat (jamais le dernier).', [20, 28, 36, 44]),
  hai_hemorragie: B('haima', 'Hémorragie', 'Une statue qui saigne et se brise éclabousse : les statues proches saignent à leur tour ({v} par seconde).', [4, 6, 8, 10]),
  hai_caillot: B('haima', 'Caillot', 'Les statues qui saignent te font {v} % de dégâts en moins.', [8, 12, 16, 20]),
  hai_maree: B('haima', 'Marée rouge', 'Légendaire : toutes les 7 s, chaque statue qui saigne prend {v} dégâts d\'un coup, et tu récupères 2 points de vie pour chacune.', [15, 22, 30, 38], { leg: true }),
  hai_meta: B('haima', 'Soif éternelle', 'Métamorphose : chaque coup te rend {v} % de ses dégâts en vie, mais plus rien d\'autre ne te soigne.', [5, 5, 5, 5], { meta: true }),
  // ---- Chronia, le Temps : les statues ralenties bougent et attaquent moins vite ; des coups qui reviennent ; un retour en arrière
  chr_frappe: B('chronia', 'Lame lente', 'Tes coups ralentissent les statues {v} s : elles bougent et attaquent un tiers moins vite.', [1, 1.5, 2, 2.5], { slot: 'atk' }),
  chr_bouclier: B('chronia', 'Instant figé', 'Ta capacité spéciale fige le temps autour de toi : les statues proches s\'arrêtent {v} s (les gardiens ralentissent).', [1, 1.4, 1.8, 2.2], { slot: 'spc' }),
  chr_esquive: B('chronia', 'Pas hors du temps', 'Ton esquive ralentit les statues autour de toi pendant {v} s.', [1.5, 2, 2.5, 3], { slot: 'dodge' }),
  chr_parade: B('chronia', 'Contretemps', 'Une parade parfaite fait revenir ta capacité spéciale : {v} % de sa recharge en moins.', [25, 35, 45, 55], { slot: 'parry' }),
  chr_echo: B('chronia', 'Écho', 'Un coup sur trois se répète une demi-seconde plus tard ({v} % de ses dégâts).', [45, 60, 75, 90]),
  chr_sablier: B('chronia', 'Sablier', 'Une fois par salle, un coup mortel est effacé : tu reviens à la vie que tu avais 3 s plus tôt ({v} % au moins).', [30, 45, 60, 75]),
  chr_hate: B('chronia', 'Hâte', 'Ta capacité spéciale revient {v} % plus vite.', [10, 15, 20, 25]),
  chr_lenteur: B('chronia', 'Lenteur', 'Les statues ralenties prennent {v} % de dégâts en plus.', [15, 22, 30, 38]),
  chr_aube: B('chronia', 'Aube', 'Au début de chaque combat, toutes les statues sont ralenties pendant {v} s.', [2, 3, 4, 5]),
  chr_arret: B('chronia', 'Arrêt du temps', 'Légendaire : toutes les 10 s, tout s\'arrête autour de toi pendant {v} s (les gardiens ralentissent).', [0.8, 1.1, 1.4, 1.7], { leg: true }),
  chr_meta: B('chronia', 'Hors du temps', 'Métamorphose : les statues sont toujours ralenties, et {v} % de tes coups se répètent ; mais tu reçois 30 % de dégâts en plus.', [50, 50, 50, 50], { meta: true }),
  // ---- les bénédictions à déclencheur (jouées par procTrig dans sim.js, comme celles d'items2.js)
  tha_bruine: B('thalassa', 'Bruine', 'Toutes les 4 s en combat : les statues proches sont trempées {v} s.', [2, 3, 4, 5], { tr: { on: 'tick', n: 240, fx: 'soakA', r: 3.4 } }),
  tha_lame_fond: B('thalassa', 'Lame de fond', 'Chaque coup final : une vague blesse tout autour ({v} dégâts).', [10, 14, 18, 24], { tr: { on: 'finish', fx: 'wave', r: 2.6 } }),
  tha_embruns: B('thalassa', 'Embruns', 'Chaque esquive parfaite : une vague blesse tout autour ({v} dégâts).', [14, 20, 26, 32], { tr: { on: 'perfect', fx: 'wave', r: 3.2 } }),
  tha_noyade: B('thalassa', 'Noyade', 'Chaque statue brisée : les statues proches sont trempées {v} s.', [2, 3, 4, 5], { tr: { on: 'kill', fx: 'soakA', r: 2.8 } }),
  tha_flux: B('thalassa', 'Flux', 'Quand tu es touché : une vague repousse tout autour ({v} dégâts).', [10, 15, 20, 25], { tr: { on: 'hurt', fx: 'wave', r: 3 } }),
  tha_perles: B('thalassa', 'Perles', 'Quand une salle est vidée : +{v} de poussière d\'or.', [6, 9, 12, 15], { tr: { on: 'cleared', fx: 'dust' } }),
  tha_maree_haute: B('thalassa', 'Marée haute', 'Au début de chaque salle : tu cours bien plus vite pendant {v} s.', [2, 3, 4, 5], { tr: { on: 'room', fx: 'haste' } }),
  tha_trident: B('thalassa', 'Trident', 'Chaque coup final : 3 lances d\'eau partent en éventail ({v} dégâts).', [8, 11, 14, 18], { tr: { on: 'finish', fx: 'fan', nn: 3, kind: 'eau' } }),
  tha_abysse: B('thalassa', 'Appel de l\'abysse', 'Toutes les 6 s sous 40 % de vie : tu regagnes {v} points de vie.', [2, 3, 4, 5], { tr: { on: 'low', n: 360, fx: 'heal' } }),
  tha_ecume: B('thalassa', 'Écume', '12 % de chances à chaque coup : la statue prend {v} % de dégâts en plus pendant 4 s.', [15, 20, 25, 30], { tr: { on: 'hit', p: 0.12, fx: 'mark', d: 4, cd: 30 } }),
  tha_reflux: B('thalassa', 'Reflux', 'Chaque parade : une vague repousse tout autour ({v} dégâts).', [10, 14, 18, 22], { tr: { on: 'parry', fx: 'wave', r: 3.2 } }),
  ghe_grele: B('ghera', 'Grêle de pierres', 'Toutes les 5 s en combat : des éclats tombent sur 2 statues ({v} dégâts).', [12, 16, 20, 26], { tr: { on: 'tick', n: 300, fx: 'rock', nn: 2 } }),
  ghe_fissure: B('ghera', 'Fissure', 'Chaque coup final : un éclat tombe sur la statue ({v} dégâts).', [12, 17, 22, 28], { tr: { on: 'finish', fx: 'rock', nn: 1 } }),
  ghe_crans: B('ghera', 'Bouclier de roc', 'Chaque esquive parfaite : la pierre te couvre et arrête le prochain coup.', [1, 1, 1, 1], { tr: { on: 'perfect', fx: 'stone', cd: 120 } }),
  ghe_carriere: B('ghera', 'Carrière', 'Toutes les 4 statues brisées : des éclats tombent sur 3 statues ({v} dégâts).', [10, 14, 18, 22], { tr: { on: 'killN', n: 4, fx: 'rock', nn: 3 } }),
  ghe_riposte: B('ghera', 'Écroulement', 'Quand tu es touché : des éclats tombent sur 2 statues ({v} dégâts).', [12, 18, 24, 30], { tr: { on: 'hurt', fx: 'rock', nn: 2 } }),
  ghe_filon: B('ghera', 'Filon', 'Chaque élite ou champion brisé : +{v} de poussière d\'or.', [10, 15, 20, 25], { tr: { on: 'elite', fx: 'dust' } }),
  ghe_assise: B('ghera', 'Assise', 'Quand une salle est vidée : +{v} point(s) de vie maximum.', [1, 1, 2, 2], { tr: { on: 'cleared', fx: 'maxhp' } }),
  ghe_menhir: B('ghera', 'Menhir', 'Toutes les 6 s sous 40 % de vie : la pierre te couvre et arrête le prochain coup.', [1, 1, 1, 1], { tr: { on: 'low', n: 360, fx: 'stone' } }),
  ghe_poussiere: B('ghera', 'Nuage de poussière', 'Chaque esquive : tu es intouchable {v} s de plus.', [0.1, 0.15, 0.2, 0.25], { tr: { on: 'dodge', fx: 'inv', cd: 30 } }),
  ghe_pic: B('ghera', 'Pic', '10 % de chances à chaque coup : un éclat tombe sur la statue ({v} dégâts).', [14, 20, 26, 32], { tr: { on: 'hit', p: 0.1, fx: 'rock', nn: 0, cd: 20 } }),
  ghe_titan: B('ghera', 'Colère du titan', 'Chaque coup sur un gardien : un éclat tombe sur lui ({v} dégâts), au plus une fois par seconde.', [8, 12, 16, 20], { tr: { on: 'boss', fx: 'rock', nn: 0, cd: 60 } }),
  hai_rituel: B('haima', 'Rituel', 'Toutes les 5 s en combat : les statues proches saignent ({v} par seconde).', [4, 6, 8, 10], { tr: { on: 'tick', n: 300, fx: 'bleedA', r: 3.4 } }),
  hai_curee: B('haima', 'Curée', 'Chaque statue brisée : tu regagnes {v} point(s) de vie.', [1, 1, 2, 2], { tr: { on: 'kill', fx: 'heal', cd: 30 } }),
  hai_sacrifice: B('haima', 'Sacrifice', 'Quand tu es touché : +{v} % de dégâts pendant 4 s.', [20, 30, 40, 50], { tr: { on: 'hurt', fx: 'rage', d: 4 } }),
  hai_estoc: B('haima', 'Estoc', 'Chaque coup final : la statue saigne fort ({v} par seconde).', [6, 9, 12, 15], { tr: { on: 'finish', fx: 'bleedT' } }),
  hai_fievre: B('haima', 'Fièvre', 'Toutes les 3 s sous 40 % de vie : +{v} % de dégâts pendant 3 s.', [25, 35, 45, 55], { tr: { on: 'low', n: 180, fx: 'rage', d: 3 } }),
  hai_veine: B('haima', 'Veine ouverte', 'Chaque coup critique : les statues proches saignent ({v} par seconde).', [5, 7, 9, 12], { tr: { on: 'crit', fx: 'bleedA', r: 2.4, cd: 20 } }),
  hai_offrande: B('haima', 'Offrande', 'Chaque élite ou champion brisé : +{v} points de vie maximum.', [2, 3, 3, 4], { tr: { on: 'elite', fx: 'maxhp' } }),
  hai_coupe: B('haima', 'Coupe rouge', 'Quand une salle est vidée : tu regagnes {v} points de vie.', [3, 4, 5, 6], { tr: { on: 'cleared', fx: 'heal' } }),
  hai_pas_rouge: B('haima', 'Pas rouge', 'Chaque esquive parfaite : +{v} % de dégâts pendant 3 s.', [25, 35, 45, 55], { tr: { on: 'perfect', fx: 'rage', d: 3 } }),
  hai_entaille: B('haima', 'Entaille profonde', '15 % de chances à chaque coup : la statue saigne fort ({v} par seconde).', [6, 9, 12, 15], { tr: { on: 'hit', p: 0.15, fx: 'bleedT', cd: 20 } }),
  hai_parade_rouge: B('haima', 'Garde rouge', 'Chaque parade : les statues proches saignent ({v} par seconde).', [5, 7, 9, 12], { tr: { on: 'parry', fx: 'bleedA', r: 3.2 } }),
  chr_pendule: B('chronia', 'Pendule', 'Toutes les 5 s en combat : les statues proches sont ralenties {v} s.', [1.5, 2, 2.5, 3], { tr: { on: 'tick', n: 300, fx: 'slowA', r: 3.6 } }),
  chr_instant: B('chronia', 'Instant suspendu', 'Chaque esquive parfaite : le temps ralentit {v} s.', [1, 1.5, 2, 2.5], { tr: { on: 'perfect', fx: 'slow' } }),
  chr_retour: B('chronia', 'Retour', 'Quand tu es touché : tu es intouchable {v} s.', [0.4, 0.6, 0.8, 1], { tr: { on: 'hurt', fx: 'inv', cd: 180 } }),
  chr_horloge: B('chronia', 'Horloge', 'Chaque coup final : la statue est ralentie {v} s.', [2, 3, 4, 5], { tr: { on: 'finish', fx: 'slowT' } }),
  chr_heure: B('chronia', 'Dernière heure', 'Toutes les 4 statues brisées : toutes les statues sont ralenties {v} s.', [2, 3, 4, 5], { tr: { on: 'killN', n: 4, fx: 'slowA', r: 30 } }),
  chr_patience: B('chronia', 'Patience', 'Au début de chaque salle : tu es intouchable {v} s.', [0.5, 1, 1.5, 2], { tr: { on: 'room', fx: 'inv' } }),
  chr_cycle: B('chronia', 'Cycle', 'Quand une salle est vidée : tu regagnes {v} points de vie.', [2, 3, 4, 5], { tr: { on: 'cleared', fx: 'heal' } }),
  chr_age: B('chronia', 'Âge d\'or', 'Chaque élite ou champion brisé : +{v} de poussière d\'or.', [10, 15, 20, 25], { tr: { on: 'elite', fx: 'dust' } }),
  chr_battement: B('chronia', 'Battement', '12 % de chances à chaque coup : la statue est ralentie {v} s.', [2, 2.5, 3, 4], { tr: { on: 'hit', p: 0.12, fx: 'slowT', cd: 20 } }),
  chr_sursis: B('chronia', 'Sursis', 'Toutes les 6 s sous 40 % de vie : le temps ralentit {v} s.', [1, 1.5, 2, 2.5], { tr: { on: 'low', n: 360, fx: 'slow' } }),
  chr_garde: B('chronia', 'Garde du temps', 'Chaque parade : les statues proches sont ralenties {v} s.', [1.5, 2, 2.5, 3], { tr: { on: 'parry', fx: 'slowA', r: 3.4 } }),
  // ---- les duos
  duo_electro: B('thalassa', 'Électrocution', 'Duo de Thalassa et d\'Ilyra : un éclair sur une statue trempée fait {v} dégâts de plus et saute à la plus proche.', [12, 12, 12, 12], { duo: ['thalassa', 'ilyra'] }),
  duo_glace_vive: B('thalassa', 'Gel instantané', 'Duo de Thalassa et de Morvane : le givre gèle d\'un coup une statue trempée.', [1, 1, 1, 1], { duo: ['thalassa', 'morvane'] }),
  duo_buee: B('thalassa', 'Vapeur brûlante', 'Duo de Thalassa et d\'Aurane : une statue trempée qui prend feu éclate en vapeur : {v} dégâts autour.', [16, 16, 16, 16], { duo: ['thalassa', 'aurane'] }),
  duo_houle: B('thalassa', 'Tempête marine', 'Duo de Thalassa et de Kéos : tes rafales trempent et font {v} dégâts de plus aux statues trempées.', [10, 10, 10, 10], { duo: ['thalassa', 'keos'] }),
  duo_tellur: B('ghera', 'Foudre tellurique', 'Duo de Ghéra et d\'Ilyra : chaque éclat de roche appelle un éclair ({v} dégâts).', [10, 10, 10, 10], { duo: ['ghera', 'ilyra'] }),
  duo_glacier: B('ghera', 'Glacier', 'Duo de Ghéra et de Morvane : quand ton armure de pierre arrête un coup, les statues proches gèlent ({v} givres).', [3, 3, 3, 3], { duo: ['ghera', 'morvane'] }),
  duo_lave: B('ghera', 'Lave', 'Duo de Ghéra et d\'Aurane : les éclats de roche enflamment ({v} par seconde).', [8, 8, 8, 8], { duo: ['ghera', 'aurane'] }),
  duo_mitraille: B('ghera', 'Mitraille', 'Duo de Ghéra et de Kéos : tes rafales projettent quatre éclats de roche ({v} dégâts chacun).', [10, 10, 10, 10], { duo: ['ghera', 'keos'] }),
  duo_sang_foudre: B('haima', 'Sang électrique', 'Duo de Haïma et d\'Ilyra : chaque éclair qui touche une statue qui saigne te rend {v} point de vie.', [1, 1, 1, 1], { duo: ['haima', 'ilyra'] }),
  duo_sang_fige: B('haima', 'Sang figé', 'Duo de Haïma et de Morvane : les statues gelées saignent ({v} par seconde) même sans bouger, deux fois plus fort.', [6, 6, 6, 6], { duo: ['haima', 'morvane'] }),
  duo_sang_bout: B('haima', 'Sang bouillant', 'Duo de Haïma et d\'Aurane : les statues qui brûlent saignent aussi ({v} par seconde).', [4, 4, 4, 4], { duo: ['haima', 'aurane'] }),
  duo_lames_rouges: B('haima', 'Lames rouges', 'Duo de Haïma et de Kéos : tes lames de vent et tes rafales font saigner ({v} par seconde).', [5, 5, 5, 5], { duo: ['haima', 'keos'] }),
  duo_foudre_rep: B('chronia', 'Foudre répétée', 'Duo de Chronia et d\'Ilyra : chaque éclair retombe une seconde plus tard ({v} % de ses dégâts).', [60, 60, 60, 60], { duo: ['chronia', 'ilyra'] }),
  duo_hiver_long: B('chronia', 'Hiver éternel', 'Duo de Chronia et de Morvane : les statues gelées le restent {v} % plus longtemps.', [60, 60, 60, 60], { duo: ['chronia', 'morvane'] }),
  duo_braise_lente: B('chronia', 'Braise lente', 'Duo de Chronia et d\'Aurane : une statue ralentie brûle {v} % plus longtemps et plus fort.', [50, 50, 50, 50], { duo: ['chronia', 'aurane'] }),
  duo_vent_temps: B('chronia', 'Vent du temps', 'Duo de Chronia et de Kéos : tu cours {v} % plus vite, et tes esquives reviennent plus vite.', [15, 15, 15, 15], { duo: ['chronia', 'keos'] }),
  duo_boue: B('thalassa', 'Boue', 'Duo de Thalassa et de Ghéra : un éclat de roche sur une statue trempée l\'englue : elle est assommée {v} s.', [1, 1, 1, 1], { duo: ['thalassa', 'ghera'] }),
  duo_sang_lent: B('haima', 'Saignée lente', 'Duo de Haïma et de Chronia : les statues ralenties saignent deux fois plus vite ({v} % de dégâts de saignement en plus).', [100, 100, 100, 100], { duo: ['haima', 'chronia'] }),
};

// les effets. X : les outils de sim.js (foeHit, heal, chill, freeze, burn, bolt, ev, rnd, bval, rel, inPool, len, FOES, HZ, heroProj)
export function makeGods2(X) {
  const { foeHit, heal, chill, freeze, burn, bolt, ev, rnd, bval, inPool, len, FOES, HZ, heroProj } = X;
  const alive = S => S.foes.filter(F => F.hp > 0 && F.st !== 'spawn');
  const near = (S, x, z, r) => alive(S).filter(F => len(F.x - x, F.z - z) < r + FOES[F.type].r);
  const boss = F => FOES[F.type].boss || F.mini;
  const soak = (S, F, s) => { if (F.hp <= 0) return; if (!(F.soakT > S.f)) ev(S, 'soak', { id: F.id, x: F.x, z: F.z }); F.soakT = Math.max(F.soakT || 0, S.f + Math.round(s * HZ)); };
  const slow = (S, F, s) => { if (F.hp <= 0) return; if (!(F.slowT > S.f)) ev(S, 'slowed', { id: F.id, x: F.x, z: F.z }); F.slowT = Math.max(F.slowT || 0, S.f + Math.round(s * HZ)); };
  const bleed = (S, F, dps, s = 4) => { if (F.hp <= 0) return; if (!(F.bleedT > S.f)) ev(S, 'bleed', { id: F.id, x: F.x, z: F.z }); F.bleedT = Math.max(F.bleedT || 0, S.f + Math.round(s * HZ)); F.bleedD = Math.max(F.bleedD || 0, dps); };
  const stop = (S, F, s) => { if (boss(F)) { slow(S, F, s * 1.5); return; } F.st = 'stun'; F.t = 0; F.dur = Math.max(F.dur || 0, Math.round(s * HZ)); F.token = false; };
  const area = (S, x, z, r, dmg, by, fx) => { for (const F of near(S, x, z, r)) { foeHit(S, F, dmg, F.x - x || 0.01, F.z - z, 4, 1, false, by); if (fx) fx(F); } };
  // un éclat de roche qui tombe sur une statue (Ghéra), avec ses duos
  function rock(S, x, z, dmg) {
    ev(S, 'rock', { x, z }); const lv = bval(S, 'duo_lave'), te = bval(S, 'duo_tellur'), bo = bval(S, 'duo_boue');
    area(S, x, z, 1.4, dmg * S.run.dmgMul, 'rock', F => { if (lv) burn(S, F, lv); if (bo && F.soakT > S.f && F.hp > 0) stop(S, F, bo); });
    if (te) bolt(S, x, z, 1, te * S.run.dmgMul, true);
  }
  function wave(S, x, z, r, dmg) { ev(S, 'wave', { x, z, r }); for (const F of near(S, x, z, r)) { foeHit(S, F, dmg * S.run.dmgMul, F.x - x || 0.01, F.z - z, 9, 1, false, 'wave'); soak(S, F, 4); } }
  const stone = (S, n = 1) => { const H = S.hero; H.stone = Math.min(n, (H.stone || 0) + 1); ev(S, 'stone', { x: H.x, z: H.z }); };
  return {
    soak, slow, bleed, rock, wave, stone,
    // les dégâts d'un coup : les bonus des quatre dieux
    dmg(S, F, dmg, by, melee) {
      const H = S.hero, run = S.run;
      if (F.soakT > S.f) dmg *= 1 + (bval(S, 'tha_ressac') + bval(S, 'tha_meta')) / 100;
      if (F.slowT > S.f) dmg *= 1 + bval(S, 'chr_lenteur') / 100;
      if (melee || by === 'shield') { const fr = bval(S, 'hai_frenesie'); if (fr) dmg *= 1 + fr / 100 * Math.max(0, 1 - H.hp / run.maxHp) / 0.9;
        dmg *= 1 + bval(S, 'hai_pacte') / 100; if ((H.still || 0) >= 60) dmg *= 1 + bval(S, 'ghe_socle') / 100; }
      return dmg;
    },
    // après le coup (la statue l'a pris)
    after(S, F, dmg, by, melee, heavy) {
      const H = S.hero;
      if (melee) {
        if (bval(S, 'tha_meta')) soak(S, F, 4);
        const sf = bval(S, 'hai_soif'); if (sf && F.bleedT > S.f && rnd(S) * 100 < sf) heal(S, 1);
        const mt = bval(S, 'hai_meta'); if (mt) H.hp = Math.min(S.run.maxHp, H.hp + Math.max(1, Math.round(dmg * mt / 100)));   // la Soif éternelle : seul soin permis
        if (heavy) { const tl = bval(S, 'tha_lourd'); if (tl) { for (const G of near(S, F.x, F.z, 2.6)) soak(S, G, 4); area(S, F.x, F.z, 2.6, tl * S.run.dmgMul, 'wave'); }
          const gm = bval(S, 'ghe_masse'); if (gm && F.hp > 0) stop(S, F, gm); }
        const ec = bval(S, 'chr_echo') || (bval(S, 'chr_meta') && rnd(S) < 0.5 ? 100 : 0);
        if (ec && by !== 'chain' && ((S.echoN = (S.echoN || 0) + 1) % 3 === 0 || bval(S, 'chr_meta'))) (S.echo || (S.echo = [])).push({ t: S.f + 30, id: F.id, dmg: dmg * ec / 100, dx: 0.01, dz: 0 });
      }
    },
    // les coups de la frappe (atk) et de la capacité (spc)
    strike(S, F, slot) {
      if (F.hp <= 0) return;
      if (slot === 'atk') {
        const t = bval(S, 'tha_frappe'); if (t) soak(S, F, t);
        const g = bval(S, 'ghe_frappe'); if (g && rnd(S) * 100 < g) rock(S, F.x, F.z, 14);
        const h = bval(S, 'hai_frappe'); if (h) bleed(S, F, h);
        const c = bval(S, 'chr_frappe'); if (c) slow(S, F, c);
      }
    },
    // la capacité spéciale
    spc(S, aim) {
      const H = S.hero, ax = Math.sin(aim), az = Math.cos(aim);
      const t = bval(S, 'tha_bouclier'); if (t) wave(S, H.x + ax * 2.5, H.z + az * 2.5, 3, t);
      const g = bval(S, 'ghe_bouclier'); if (g) for (let k = 0; k < 3; k++) { const d = 2.5 + k * 1.6, s = (k - 1) * 1.2; S.haz.push({ kind: 'chute', x: H.x + ax * d + az * s, z: H.z + az * d - ax * s, r: 1.3, t: 0, tele: 20 + k * 8, dmg: 0, shadow: g * S.run.dmgMul }); }
      const h = bval(S, 'hai_bouclier'); if (h) { const L = near(S, H.x, H.z, 4); for (const F of L) bleed(S, F, h, 5); heal(S, 2 * L.length); if (L.length) ev(S, 'bleedburst', { x: H.x, z: H.z, r: 4 }); }
      const c = bval(S, 'chr_bouclier'); if (c) { for (const F of near(S, H.x, H.z, 4.5)) stop(S, F, c); ev(S, 'timestop', { x: H.x, z: H.z, r: 4.5 }); }
    },
    dodge(S) {
      const H = S.hero;
      const t = bval(S, 'tha_esquive'); if (t) { for (const F of near(S, H.x, H.z, 2.6)) { soak(S, F, 4); foeHit(S, F, t * S.run.dmgMul, F.x - H.x || 0.01, F.z - H.z, 6, 0, false, 'wave'); } ev(S, 'wave', { x: H.x, z: H.z, r: 2.6 }); }
      const g = bval(S, 'ghe_esquive'); if (g) S.haz.push({ kind: 'chute', x: H.x, z: H.z, r: 1.6, t: 0, tele: 30, dmg: 0, shadow: g * S.run.dmgMul });
      const h = bval(S, 'hai_esquive'); if (h) for (const F of near(S, H.x, H.z, 2.4)) bleed(S, F, h);
      const c = bval(S, 'chr_esquive'); if (c) { for (const F of near(S, H.x, H.z, 3.5)) slow(S, F, c); ev(S, 'timestop', { x: H.x, z: H.z, r: 3.5, soft: true }); }
    },
    parry(S, src) {
      const H = S.hero;
      const t = bval(S, 'tha_parade'); if (t && src && src.hp > 0) { soak(S, src, 4); foeHit(S, src, t * S.run.dmgMul, src.x - H.x || 0.01, src.z - H.z, 14, 2, true, 'wave'); ev(S, 'wave', { x: src.x, z: src.z, r: 1.2 }); }
      const g = bval(S, 'ghe_parade'); if (g) stone(S, g);
      const h = bval(S, 'hai_parade'); if (h) heal(S, h);
      const c = bval(S, 'chr_parade'); if (c && H.scd > 0) H.scd = Math.round(H.scd * (1 - c / 100));
    },
    // le héros va prendre un coup : l'armure de pierre, les réductions ; renvoie les dégâts (0 : arrêté)
    hurt(S, dmg, src) {
      const H = S.hero;
      if (H.stone > 0) { H.stone--; ev(S, 'stonebreak', { x: H.x, z: H.z }); const gl = bval(S, 'duo_glacier'); if (gl) for (const F of near(S, H.x, H.z, 3.5)) chill(S, F, gl); return 0; }
      dmg *= 1 - (bval(S, 'ghe_peau') + bval(S, 'ghe_meta')) / 100;
      if (src && src.bleedT > S.f) dmg *= 1 - bval(S, 'hai_caillot') / 100;
      if (bval(S, 'chr_meta')) dmg *= 1.3;
      return dmg;
    },
    // le héros tombe à 0 : le Sablier le ramène (une fois par salle)
    death(S) {
      const v = bval(S, 'chr_sablier'), H = S.hero; if (!v || S.room.sablier) return false;
      S.room.sablier = true; const past = (H.hpHist || [])[0] ?? S.run.maxHp; H.hp = Math.max(Math.round(S.run.maxHp * v / 100), past); H.inv = 90; H.st = 'free'; ev(S, 'rewind', { x: H.x, z: H.z }); return true;
    },
    kill(S, F) {
      const g = bval(S, 'tha_gerbe'); if (g && F.soakT > S.f) { ev(S, 'wave', { x: F.x, z: F.z, r: 2.4 }); area(S, F.x, F.z, 2.4, g * S.run.dmgMul, 'wave', G => soak(S, G, 3)); }
      const e = bval(S, 'ghe_eboulis'); if (e) rock(S, F.x, F.z, e);
      const h = bval(S, 'hai_hemorragie'); if (h && F.bleedT > S.f) { ev(S, 'bleedburst', { x: F.x, z: F.z, r: 2.6 }); for (const G of near(S, F.x, F.z, 2.6)) bleed(S, G, h); }
    },
    // chaque pas d'une statue : le saignement ; renvoie false si elle s'est brisée
    foeTick(S, F) {
      const sf = bval(S, 'duo_sang_fige'), frozen = F.frozen > 0;
      if ((F.bleedT > S.f || (sf && frozen)) && S.f % 30 === 0) {
        const moving = Math.hypot(F.vx || 0, F.vz || 0) > 0.3 || F.st === 'move' || F.st === 'act';
        let d = (F.bleedT > S.f ? F.bleedD : sf) * (moving || (sf && frozen) ? 1 : 0.5) / 2;
        if (F.slowT > S.f) d *= 1 + bval(S, 'duo_sang_lent') / 100;
        foeHit(S, F, d, 0.01, 0, 0, 0, false, 'bleed'); if (F.hp <= 0) return 0;
      }
      if (F.burn > 0 && S.f % 30 === 0) { const sb = bval(S, 'duo_sang_bout'); if (sb) bleed(S, F, sb, 1); }
      // ralentie : un pas sur trois, elle ne fait rien (ses gestes et ses annonces durent un tiers de plus)
      if ((F.slowT > S.f || bval(S, 'chr_meta') || S.f < (S.room.aube || 0)) && S.f % 3 === 0) { F.t--; return 2; }
      return true;
    },
    spd(S, F) { return F.soakT > S.f ? 0.75 : 1; },
    kb(S, F) { return F.soakT > S.f ? 1.5 : 1; },
    heroSpd(S) { return (bval(S, 'ghe_meta') ? 0.75 : 1) * (1 + bval(S, 'duo_vent_temps') / 100); },
    noDodge(S) { return !!bval(S, 'ghe_meta'); },
    noParry(S) { return !!bval(S, 'tha_meta'); },
    noPool(S) { return !!bval(S, 'tha_source'); },
    noHeal(S) { return !!bval(S, 'hai_meta'); },
    freezeK(S) { return 1 + bval(S, 'duo_hiver_long') / 100; },
    // les duos branchés sur les quatre premiers dieux
    bolted(S, F, dmg) {
      if (F.soakT > S.f) { const e = bval(S, 'duo_electro'); if (e && F.hp > 0) { foeHit(S, F, e * S.run.dmgMul, 0.01, 0, 0, 0, false, 'chain'); let B = null, bd = 4; for (const G of alive(S)) { const d = len(G.x - F.x, G.z - F.z); if (G !== F && d < bd) { B = G; bd = d; } } if (B) { ev(S, 'arc', { x1: F.x, z1: F.z, x2: B.x, z2: B.z }); foeHit(S, B, e * S.run.dmgMul, 0.01, 0, 0, 0, false, 'chain'); } } }
      if (F.bleedT > S.f) { const h = bval(S, 'duo_sang_foudre'); if (h) heal(S, h); }
    },
    boltAgain(S, x, z, r, dmg, strike) { const k = bval(S, 'duo_foudre_rep'); if (k) (S.later ||= []).push({ f: S.f + 60, x, z, r, dmg: dmg * k / 100, strike }); },
    chilled(S, F) { if (F.soakT > S.f && bval(S, 'duo_glace_vive') && F.hp > 0 && !(F.frozen > 0)) { F.soakT = 0; freeze(S, F, boss(F) ? 70 : 120); return true; } return false; },
    burned(S, F) {
      if (F.soakT > S.f) { const v = bval(S, 'duo_buee'); if (v) { F.soakT = 0; ev(S, 'wave', { x: F.x, z: F.z, r: 2.4 }); area(S, F.x, F.z, 2.4, v * S.run.dmgMul, 'fire'); } }
      if (F.slowT > S.f) { const k = bval(S, 'duo_braise_lente'); if (k) { F.burn = Math.round(F.burn * (1 + k / 100)); F.burnD = Math.round(F.burnD * (1 + k / 200)); } }
    },
    gusted(S, F, x, z) {
      if (bval(S, 'duo_houle')) { if (F.soakT > S.f && F.hp > 0) foeHit(S, F, bval(S, 'duo_houle') * S.run.dmgMul, F.x - x || 0.01, F.z - z, 4, 0, false, 'wave'); soak(S, F, 3); }
      const lr = bval(S, 'duo_lames_rouges'); if (lr) bleed(S, F, lr);
    },
    gust(S, x, z) { const m = bval(S, 'duo_mitraille'); if (m) for (let k = 0; k < 4; k++) heroProj(S, k * Math.PI / 2 + 0.4, 18, m * S.run.dmgMul, 'dague', 1, 'rel', { x, z }); },
    // chaque pas du héros : les légendaires, la Source, le Pacte de sang, le Rempart, le Socle, la Hâte, l'Aube, le passé du Sablier
    heroTick(S) {
      const H = S.hero, run = S.run, fight = S.room.phase === 'fight' && H.hp > 0, f = S.f;
      if (f % 30 === 0) { (H.hpHist ||= []).push(H.hp); if (H.hpHist.length > 6) H.hpHist.shift(); }
      H.still = Math.hypot(H.vx, H.vz) < 0.4 ? (H.still || 0) + 1 : 0;
      if (fight && !S.room.rempart) { S.room.rempart = true; const r = bval(S, 'ghe_rempart'); if (r) { H.stone = 0; for (let i = 0; i < r; i++) stone(S, r); } }
      if (fight && !S.room.f0) { S.room.f0 = f; const a = bval(S, 'chr_aube'); if (a) { S.room.aube = f + Math.round(a * HZ); ev(S, 'timestop', { x: H.x, z: H.z, r: 9, soft: true }); } }
      const hs = bval(S, 'chr_hate'); if (hs && H.scd > 0 && f % Math.round(100 / hs) === 0) H.scd--;
      if (bval(S, 'duo_vent_temps') && H.dcd > 1 && f % 6 === 0) H.dcd--;   // les esquives reviennent environ 15 % plus vite
      if (!fight) return;
      const so = bval(S, 'tha_source'); if (so && f % 60 === 0 && inPool(S, H.x, H.z)) heal(S, so);
      if (bval(S, 'hai_pacte') && f % 180 === 0 && H.hp > 1) H.hp--;
      if (bval(S, 'ghe_meta') && f % (8 * HZ) === 0 && !(H.stone > 0)) stone(S, 1);
      const ct = bval(S, 'tha_courant'); if (ct && f % (5 * HZ) === 0) wave(S, H.x, H.z, 3.2, ct);
      const rz = bval(S, 'tha_raz'); if (rz && f % (8 * HZ) === 0) wave(S, H.x, H.z, 30, rz);
      const gs = bval(S, 'ghe_seisme'); if (gs && f % (6 * HZ) === 0) { ev(S, 'slam', { x: H.x, z: H.z, r: 3.5, hero: true, big: true }); for (const F of near(S, H.x, H.z, 3.5)) { foeHit(S, F, gs * run.dmgMul, F.x - H.x || 0.01, F.z - H.z, 5, 1, true, 'rock'); if (F.hp > 0) stop(S, F, 0.5); } }
      const hm = bval(S, 'hai_maree'); if (hm && f % (7 * HZ) === 0) { const L = alive(S).filter(F => F.bleedT > S.f); for (const F of L) foeHit(S, F, hm * run.dmgMul, 0.01, 0, 0, 1, false, 'bleed'); heal(S, 2 * L.length); if (L.length) ev(S, 'bleedburst', { x: H.x, z: H.z, r: 9 }); }
      const ar = bval(S, 'chr_arret'); if (ar && f % (10 * HZ) === 0) { for (const F of near(S, H.x, H.z, 8)) stop(S, F, ar); ev(S, 'timestop', { x: H.x, z: H.z, r: 8 }); }
      if (S.later?.length) S.later = S.later.filter(L => { if (L.f > f) return true; bolt(S, L.x, L.z, L.r, L.dmg, L.strike, true); return false; });
    },
  };
}
