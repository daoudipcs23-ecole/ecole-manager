// ===== 1. TES CLES SUPABASE - A REMPLACER =====
// Va sur supabase.com -> Ton projet -> Settings -> API -> copie "Project URL" et la cle "anon / publishable"
// ⚠️ L'adresse ci-dessous n'a que 19 lettres avant ".supabase.co" (il en faut 20) : une lettre manque.
//    Remplace-la par un COPIER-COLLER de la "Project URL" de ton tableau de bord.
const SUPABASE_URL = "https://puzwvwtyayabbroamwet.supabase.co";
const SUPABASE_KEY = "sb_publishable_tccsgWB3ejSLdqFF9NdqOw_sTtJxDcl";

const URL_VALIDE = /^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(SUPABASE_URL);
let supabaseClient = null;
if (typeof supabase !== 'undefined') {
  supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
}

// Verifie que la connexion a Supabase peut marcher AVANT tout appel
function connexionOk(){
  if(!supabaseClient){
    alert("Le script Supabase ne s'est pas chargé (internet coupé, VPN ou bloqueur de pub). Recharge la page.");
    return false;
  }
  if(!URL_VALIDE){
    alert("L'adresse Supabase dans app.js est incorrecte (20 lettres attendues avant .supabase.co). Copie la Project URL depuis Supabase → Settings → API.");
    return false;
  }
  return true;
}
// Message clair a la place de "TypeError: NetworkError..."
function messageErreur(error){
  const m = String((error && error.message) || error || '');
  if(/NetworkError|Failed to fetch|Load failed|fetch/i.test(m)){
    return "Impossible de joindre le serveur. Vérifie ta connexion internet (désactive le VPN) et l'adresse du projet Supabase.";
  }
  return m;
}
// Filet de securite : toute erreur imprevue affiche un message clair
window.addEventListener('unhandledrejection', e => { alert('Erreur : ' + messageErreur(e.reason)); });

// ===== 2. SECURITE =====
// On nettoie ce que l'utilisateur tape (anti-XSS) et on echappe tout ce qu'on affiche
function clean(t){ return String(t||'').replace(/[<>"'&]/g,'').trim().slice(0,100); }
function esc(t){ return String(t==null?'':t).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

// ===== 3. VARIABLES =====
let ecoleActuelle = null;
let configAdmin = { prix: 15000, wave: '', orange_money: '', mtn: '', whatsapp_admin: '', code_secret: 'ECOLE2026' };
let listeElevesData = [];
let paiementsData = [];

// ===== 4. CONFIG ADMIN (Tes paiements) =====
async function chargerConfig(){
  if(!supabaseClient || !URL_VALIDE) return;
  try{
    const { data } = await supabaseClient.from('admin_config').select('*').eq('id',1).maybeSingle();
    if(data) configAdmin = data;
    document.getElementById('trialInfo').innerText = `1er mois gratuit - Ensuite ${configAdmin.prix} F / mois`;
  }catch(e){}
}

// ===== 5. CONNEXION + ESSAI 30 JOURS =====
async function seConnecter(){
  if(!connexionOk()) return;
  let nom = clean(document.getElementById('ecoleNom').value);
  let pin = clean(document.getElementById('pinInput').value);
  if(!nom) return alert('Mets le nom de l’école');
  if(!/^[0-9]{4}$/.test(pin)) return alert('Ton PIN doit faire 4 chiffres');

  // Si la lecture echoue (reseau), on s'arrete : on ne tente SURTOUT pas de creer une ecole
  const { data: exist, error: errLecture } = await supabaseClient.from('ecoles').select('*').eq('nom', nom).maybeSingle();
  if(errLecture) return alert('Erreur : ' + messageErreur(errLecture));

  if(exist){
    if(exist.pin !== pin) return alert('PIN faux - Accès refusé');
    ecoleActuelle = exist;
  } else {
    const { data: nouvelle, error } = await supabaseClient.from('ecoles').insert([{nom, pin}]).select().single();
    if(error) return alert('Erreur : ' + messageErreur(error));
    ecoleActuelle = nouvelle;
    alert('Bienvenue ! Ton essai gratuit de 30 jours commence MAINTENANT.');
  }

  let fin = new Date(ecoleActuelle.fin_essai);
  let maintenant = new Date();
  if(maintenant > fin && !ecoleActuelle.est_payant){
    document.getElementById('loginPage').classList.add('hidden');
    document.getElementById('appPage').classList.add('hidden');
    document.getElementById('blockedPage').classList.remove('hidden');
    document.getElementById('prixAfficheBloque').innerText = configAdmin.prix + ' F';
    document.getElementById('paiementsBloque').innerHTML = `
      ${configAdmin.wave?`<div>🌊 <b>Wave:</b> ${esc(configAdmin.wave)}</div>`:''}
      ${configAdmin.orange_money?`<div>🟠 <b>Orange Money:</b> ${esc(configAdmin.orange_money)}</div>`:''}
      ${configAdmin.mtn?`<div>🟡 <b>MTN MoMo:</b> ${esc(configAdmin.mtn)}</div>`:''}
      ${!configAdmin.wave && !configAdmin.orange_money && !configAdmin.mtn ? '<div style="color:red">Admin pas encore configuré. Contacte le créateur.</div>':''}`;
    return;
  }

  let jours = Math.ceil((fin - maintenant)/(1000*60*60*24));
  document.getElementById('joursRestants').innerText = ecoleActuelle.est_payant ? '✅ Abonnement actif' : `Essai gratuit : ${jours} jours restants`;
  document.getElementById('nomEcoleAffiche').innerText = nom;
  document.getElementById('loginPage').classList.add('hidden');
  document.getElementById('appPage').classList.remove('hidden');
  chargerDonnees();
}

// ===== 6. DEBLOCAGE =====
async function debloquerAvecCode(){
  if(!connexionOk()) return;
  let code = document.getElementById('codeDeblocage').value.trim();
  let aujourdhui = new Date().toISOString().slice(0,10).replace(/-/g,'');
  let codeAttendu = configAdmin.code_secret + '-' + aujourdhui;
  if(code === codeAttendu || code === configAdmin.code_secret){
    let nouvelleFin = new Date(Date.now() + 30*24*60*60*1000).toISOString();
    const { error } = await supabaseClient.from('ecoles').update({fin_essai: nouvelleFin, est_payant: true}).eq('id', ecoleActuelle.id);
    if(error) return alert('Erreur : ' + messageErreur(error));
    alert('Débloqué pour 30 jours !'); location.reload();
  } else alert('Code faux. Envoie ta preuve sur WhatsApp.');
}
function demanderDeblocage(){
  let msg = `Bonjour, je suis ${ecoleActuelle?.nom || 'une école'}. Mon essai est fini. J'ai payé ${configAdmin.prix} F. Voici ma preuve. Merci de me débloquer.`;
  window.open(`https://wa.me/225${configAdmin.whatsapp_admin}?text=${encodeURIComponent(msg)}`);
}

// ===== 7. ADMIN - TOI SEUL =====
function ouvrirAdmin(){
  document.getElementById('loginPage').classList.add('hidden');
  document.getElementById('blockedPage').classList.add('hidden');
  document.getElementById('adminPage').classList.remove('hidden');
  document.getElementById('adminWave').value = configAdmin.wave || '';
  document.getElementById('adminOrange').value = configAdmin.orange_money || '';
  document.getElementById('adminMTN').value = configAdmin.mtn || '';
  document.getElementById('adminPrix').value = configAdmin.prix;
  document.getElementById('adminWhatsApp').value = configAdmin.whatsapp_admin || '';
  document.getElementById('adminCodeSecret').value = configAdmin.code_secret || '';
}
function fermerAdmin(){ document.getElementById('adminPage').classList.add('hidden'); document.getElementById('loginPage').classList.remove('hidden'); }
async function sauvegarderAdmin(){
  if(!connexionOk()) return;
  let maj = {
    wave: clean(document.getElementById('adminWave').value),
    orange_money: clean(document.getElementById('adminOrange').value),
    mtn: clean(document.getElementById('adminMTN').value),
    prix: Number(document.getElementById('adminPrix').value)||15000,
    whatsapp_admin: clean(document.getElementById('adminWhatsApp').value),
    code_secret: clean(document.getElementById('adminCodeSecret').value) || 'ECOLE2026'
  };
  const { error } = await supabaseClient.from('admin_config').update(maj).eq('id',1);
  if(error) return alert('Erreur : ' + messageErreur(error));
  configAdmin = {...configAdmin, ...maj};
  alert('Tes paiements sont sauvegardés dans Supabase !');
}
function genererCodeClient(){
  let code = configAdmin.code_secret + '-' + new Date().toISOString().slice(0,10).replace(/-/g,'');
  document.getElementById('adminCodeGen').innerHTML = `<b>Code du jour à donner au client :</b><br><span style="font-size:20px;color:green">${esc(code)}</span><br><small>Ce code ne marche que aujourd'hui.</small>`;
}

// ===== 8. FONCTIONS ECOLE =====
async function ajouterEleve(){
  let nom = clean(document.getElementById('nomEleve').value);
  let classe = clean(document.getElementById('classeEleve').value);
  let tel = clean(document.getElementById('telParent').value).replace(/\s/g,'');
  if(!nom||!tel) return alert('Nom + WhatsApp obligatoires');
  const { error } = await supabaseClient.from('eleves').insert([{ecole_id: ecoleActuelle.id, nom, classe, tel_parent: tel}]);
  if(error) return alert('Erreur : ' + messageErreur(error));
  alert('Élève ajouté'); document.getElementById('nomEleve').value=''; chargerDonnees();
}
async function ajouterPaiement(){
  let eleve = listeElevesData.find(e=>e.id==document.getElementById('elevePaiement').value);
  let montant = Number(document.getElementById('montantPaiement').value);
  if(!montant || montant<=0 || !eleve) return alert('Choisis un élève + montant');
  const { error } = await supabaseClient.from('paiements').insert([{ecole_id: ecoleActuelle.id, eleve_nom: eleve.nom, montant, motif: clean(document.getElementById('motifPaiement').value)}]);
  if(error) return alert('Erreur : ' + messageErreur(error));
  alert('Paiement enregistré'); document.getElementById('montantPaiement').value=''; chargerDonnees();
}
async function ajouterNote(){
  let eleve = listeElevesData.find(e=>e.id==document.getElementById('eleveNote').value);
  let note = Number(document.getElementById('valeurNote').value);
  let matiere = clean(document.getElementById('matiereNote').value);
  if(!eleve) return alert('Choisis un élève');
  if(document.getElementById('valeurNote').value==='' || isNaN(note) || note<0 || note>20) return alert('La note doit être entre 0 et 20');
  const { error } = await supabaseClient.from('notes').insert([{ecole_id: ecoleActuelle.id, eleve_nom: eleve.nom, matiere, note}]);
  if(error) return alert('Erreur : ' + messageErreur(error));
  window.open(`https://wa.me/225${eleve.tel_parent}?text=${encodeURIComponent(`Bonjour, c'est ${ecoleActuelle.nom}. Votre enfant ${eleve.nom} a eu ${note}/20 en ${matiere}.`)}`);
  document.getElementById('valeurNote').value='';
  chargerDonnees();
}
async function ajouterAbsence(){
  let eleve = listeElevesData.find(e=>e.id==document.getElementById('eleveAbsence').value);
  // Format AAAA-MM-JJ obligatoire pour une colonne de type date
  let date = document.getElementById('dateAbsence').value || new Date().toISOString().slice(0,10);
  if(!eleve) return alert('Choisis un élève');
  const { error } = await supabaseClient.from('absences').insert([{ecole_id: ecoleActuelle.id, eleve_nom: eleve.nom, date_abs: date}]);
  if(error) return alert('Erreur : ' + messageErreur(error));
  window.open(`https://wa.me/225${eleve.tel_parent}?text=${encodeURIComponent(`Bonjour, c'est ${ecoleActuelle.nom}. Votre enfant ${eleve.nom} est absent le ${date}. Merci de nous informer.`)}`);
  chargerDonnees();
}
async function supprimerEleve(id){
  let pin = prompt('Entre ton PIN Directeur pour supprimer :');
  if(pin !== ecoleActuelle.pin) return alert('PIN faux, suppression bloquée');
  if(confirm('Vraiment supprimer cet élève ?')){
    const { error } = await supabaseClient.from('eleves').delete().eq('id', id);
    if(error) return alert('Erreur : ' + messageErreur(error));
    chargerDonnees();
  }
}

// ===== 9. AFFICHAGE =====
// La recherche filtre la liste deja chargee : plus de requete a chaque lettre tapee
function afficherEleves(){
  let recherche = (document.getElementById('recherche')?.value||'').toLowerCase();
  document.getElementById('listeEleves').innerHTML = listeElevesData.filter(e=>e.nom.toLowerCase().includes(recherche)).map(e=>{
    let aPaye = paiementsData.some(p=>p.eleve_nom===e.nom);
    return `<div class="eleve-row"><div><b>${esc(e.nom)}</b><br><small>${esc(e.classe)} | ${esc(e.tel_parent)}</small></div><div><span class="badge ${aPaye?'paye':'non'}">${aPaye?'Payé':'Non payé'}</span><button class="btn-del" onclick="supprimerEleve('${esc(e.id)}')">Supprimer</button></div></div>`;
  }).join('')||'Aucun élève';
}

async function chargerDonnees(){
  if(!ecoleActuelle) return;
  const id = ecoleActuelle.id;
  const req = t => supabaseClient.from(t).select('*').eq('ecole_id', id).order('created_at',{ascending:false});
  const [r1, r2, r3, r4] = await Promise.all([req('eleves'), req('paiements'), req('notes'), req('absences')]);
  const erreur = r1.error || r2.error || r3.error || r4.error;
  if(erreur) return alert('Erreur de chargement : ' + messageErreur(erreur));

  let eleves = r1.data, paiements = r2.data, notes = r3.data, absences = r4.data;
  listeElevesData = eleves || [];
  paiementsData = paiements || [];

  let total = paiementsData.reduce((s,p)=>s+Number(p.montant||0),0);
  let payes = new Set(paiementsData.map(p=>p.eleve_nom)).size;
  let moy = notes?.length ? (notes.reduce((s,n)=>s+Number(n.note),0)/notes.length).toFixed(1) : 0;
  document.getElementById('statEleves').innerText = listeElevesData.length;
  document.getElementById('statArgent').innerText = total.toLocaleString()+' F';
  document.getElementById('statImpayes').innerText = listeElevesData.filter(e=>!paiementsData.some(p=>p.eleve_nom===e.nom)).length;
  document.getElementById('statMoyenne').innerText = moy+'/20';

  let options = listeElevesData.map(e=>`<option value="${esc(e.id)}">${esc(e.nom)} - ${esc(e.classe)}</option>`).join('');
  ['elevePaiement','eleveNote','eleveAbsence'].forEach(sid=>{ if(document.getElementById(sid)) document.getElementById(sid).innerHTML=options; });

  afficherEleves();
  document.getElementById('listeImpayes').innerHTML = listeElevesData.filter(e=>!paiementsData.some(p=>p.eleve_nom===e.nom)).map(e=>`<div>${esc(e.nom)} - ${esc(e.classe)}</div>`).join('')||'Tout le monde a payé ✅';
  document.getElementById('derniersEleves').innerHTML = listeElevesData.slice(0,3).map(e=>`<div>${esc(e.nom)} - ${esc(e.classe)}</div>`).join('');
  document.getElementById('historiquePaiements').innerHTML = paiementsData.map(p=>`<div>${esc(p.eleve_nom)} : <b>${esc(p.montant)} F</b> (${esc(p.motif)})</div>`).join('')||'Aucun paiement';
  document.getElementById('listeNotes').innerHTML = (notes||[]).map(n=>`<div>${esc(n.eleve_nom)} : ${esc(n.note)}/20 en ${esc(n.matiere)}</div>`).join('')||'Aucune note';
  document.getElementById('listeAbsences').innerHTML = (absences||[]).map(a=>`<div>${esc(a.eleve_nom)} absent le ${esc(a.date_abs)}</div>`).join('')||'Aucune absence';
}
function showTab(id,btn){ document.querySelectorAll('.tab').forEach(t=>t.classList.add('hidden')); document.getElementById('tab-'+id).classList.remove('hidden'); document.querySelectorAll('.nav-btn').forEach(b=>b.classList.remove('active')); btn.classList.add('active'); }
function deconnexion(){ location.reload(); }

// La recherche utilise le filtre local (remplace le oninput="chargerDonnees()" du HTML)
const champRecherche = document.getElementById('recherche');
if(champRecherche) champRecherche.oninput = afficherEleves;

// Avertissement clair des l'ouverture de la page si l'adresse est mauvaise
if(!URL_VALIDE) console.error('SUPABASE_URL invalide : 20 lettres attendues avant .supabase.co');

chargerConfig();
