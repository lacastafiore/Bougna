#!/usr/bin/env bash
# Installe et entretient Bougna sur un serveur. Mode d'emploi : README.md, à côté.
set -euo pipefail
cd "$(dirname "$0")"

REGLAGES=.env

erreur() { echo "✗ $*" >&2; exit 1; }
etape() { printf '\n→ %s\n' "$*"; }
compose() { docker compose --env-file "$REGLAGES" -f docker-compose.yml "$@"; }
exiger_reglages() { [ -f "$REGLAGES" ] || erreur "Lancez d'abord : ./bougna.sh installer"; }
lire() { sed -n "s/^$1=//p" "$REGLAGES" | tail -1; }

creer_reglages() {
  local domaine resend
  read -rp "Domaine [bougna.co] : " domaine
  domaine="${domaine:-bougna.co}"
  [[ "$domaine" =~ ^[a-z0-9.-]+\.[a-z]+$ ]] || erreur "Domaine invalide : $domaine"
  read -rsp "Clé Resend, commence par re_ (non affichée) : " resend
  echo
  [[ "$resend" =~ ^re_[A-Za-z0-9_]+$ ]] || erreur "Clé Resend invalide."
  umask 077
  cat >"$REGLAGES.nouveau" <<FIN
# Réglages et secrets de CE serveur, créés le $(date -u +%Y-%m-%d). Ne jamais les publier.
# À garder en lieu sûr : sans CHIFFREMENT_SECRET ni S3_CLE_CHIFFREMENT, les numéros
# d'encaissement et les documents sauvegardés sont illisibles.
DOMAINE=$domaine
# « oui » : l'application apparaît dans les moteurs de recherche.
INDEXATION=non

POSTGRES_PASSWORD=$(openssl rand -hex 32)
S3_ACCESS_KEY=bougna
S3_SECRET_KEY=$(openssl rand -hex 32)
S3_CLE_CHIFFREMENT=$(openssl rand -base64 32)
JWT_SECRET=$(openssl rand -hex 48)
OTP_SECRET=$(openssl rand -hex 48)
CHIFFREMENT_SECRET=$(openssl rand -hex 48)
PAIEMENT_WEBHOOK_SECRET=$(openssl rand -hex 48)

# Essai seulement : les paiements sont fictifs, aucun argent ne circule.
PAIEMENT_SIMULE_AUTORISE=oui

RESEND_API_KEY=$resend
RESEND_WEBHOOK_SECRET=
EMAIL_EXPEDITEUR=Bougna <notifications@bougna.co>
CODES_CANAL=EMAIL
PUSH_ACTIF=oui
EXPO_ACCESS_TOKEN=

# Nombre de jours de sauvegardes gardés sur le serveur.
JOURS_CONSERVES=14
FIN
  mv "$REGLAGES.nouveau" "$REGLAGES"
  echo "Réglages enregistrés dans infra/production/$REGLAGES"
}

# Sans ces adresses, les certificats HTTPS sont refusés, et les essais sont limités.
verifier_adresses() {
  local domaine ici sous vu manque=0
  domaine="$(lire DOMAINE)"
  [[ "$domaine" == *.localhost ]] && return 0
  ici="$(ip -4 route get 1.1.1.1 | sed -n 's/.* src \([0-9.]*\).*/\1/p')"
  for sous in app api admin fichiers; do
    vu="$(getent ahostsv4 "$sous.$domaine" | awk 'NR==1{print $1}' || true)"
    if [ "$vu" = "$ici" ]; then
      echo "✓ $sous.$domaine"
    else
      echo "✗ $sous.$domaine : ${vu:-aucune adresse} au lieu de $ici"
      manque=1
    fi
  done
  [ "$manque" = 0 ] || erreur "Corrigez ces adresses chez le gestionnaire du domaine, attendez quelques minutes, puis relancez."
}

demarrer() {
  etape "Construction (plusieurs minutes la première fois)"
  # Une image à la fois : le serveur d'essai n'a que deux processeurs.
  local image
  for image in preparation api admin web; do compose build "$image"; done
  etape "Démarrage"
  compose up -d --remove-orphans
  attendre
  docker image prune -f >/dev/null
}

attendre() {
  for _ in $(seq 1 60); do
    if [ "$(docker inspect -f '{{.State.Health.Status}}' "$(compose ps -q api)" 2>/dev/null)" = healthy ] &&
      [ -n "$(compose ps -q --status running web)" ]; then
      echo "✓ Bougna répond."
      return 0
    fi
    sleep 5
  done
  compose ps -a
  erreur "Bougna ne démarre pas. Détails : ./bougna.sh journaux"
}

sauvegarder() { compose run --rm --no-deps -T sauvegarde maintenant; }

installer() {
  docker compose version >/dev/null 2>&1 || erreur "Docker manque : lancez d'abord preparer-serveur.sh"
  if [ -f "$REGLAGES" ]; then
    echo "Réglages existants conservés."
  else
    [ -z "$(docker volume ls -q -f name='^bougna-production_postgres-data$')" ] ||
      erreur "Une base existe déjà, mais son fichier .env a disparu : remettez-le avant de continuer."
    creer_reglages
  fi
  etape "Adresses"
  verifier_adresses
  mkdir -p sauvegardes
  chmod 700 sauvegardes
  demarrer
  local domaine
  domaine="$(lire DOMAINE)"
  printf '\nApplication  https://app.%s\nBack-office  https://admin.%s\n' "$domaine" "$domaine"
  printf '\nPremière installation : ./bougna.sh administrateur\n'
}

mettre_a_jour() {
  [ -z "$(git status --porcelain --untracked-files=no)" ] || erreur "Des fichiers ont été modifiés sur le serveur : git status"
  etape "Sauvegarde avant la mise à jour"
  sauvegarder
  etape "Nouvelle version"
  git pull --ff-only
  # Le script vient peut-être de changer : la suite utilise sa nouvelle version.
  exec ./bougna.sh demarrer
}

restaurer() {
  local nom="${1:-}" reponse
  if [ -z "$nom" ]; then
    ls -1 sauvegardes
    erreur "Précisez la sauvegarde : ./bougna.sh restaurer <nom>"
  fi
  [[ "$nom" =~ ^[0-9]{8}-[0-9]{6}$ ]] && [ -d "sauvegardes/$nom" ] || erreur "Sauvegarde inconnue : $nom"
  echo "Tout ce qui a été enregistré après le $nom (heure UTC) sera remplacé."
  read -rp "Tapez « restaurer » pour continuer : " reponse
  [ "$reponse" = restaurer ] || erreur "Abandon : rien n'a changé."
  etape "Sauvegarde de l'état actuel"
  compose up -d --wait postgres
  sauvegarder
  etape "Restauration"
  compose stop web api admin minio
  compose run --rm --no-deps -T sauvegarde restaurer "$nom"
  compose up -d
  attendre
}

commande="${1:-}"
shift || true
case "$commande" in
  installer) installer ;;
  demarrer) exiger_reglages; demarrer ;;
  mettre-a-jour) exiger_reglages; mettre_a_jour ;;
  sauvegarder) exiger_reglages; sauvegarder ;;
  restaurer) exiger_reglages; restaurer "$@" ;;
  administrateur) exiger_reglages; compose exec api node dist/premier-administrateur.js ;;
  secours) exiger_reglages; compose exec api node dist/secours-administrateur.js ;;
  etat) exiger_reglages; compose ps -a; echo; df -h / | tail -1; free -h | sed -n 2p; echo; echo "Dernières sauvegardes :"; ls -1 sauvegardes | tail -3 ;;
  journaux) exiger_reglages; compose logs --tail 100 -f "$@" ;;
  arreter) exiger_reglages; compose stop ;;
  *)
    cat <<'FIN'
Usage : ./bougna.sh <commande>
  installer         première installation (relançable)
  administrateur    crée le premier administrateur
  mettre-a-jour     sauvegarde, télécharge la nouvelle version et redémarre
  etat              services, place disponible et dernières sauvegardes
  journaux [api]    messages des services (Ctrl + C pour sortir)
  sauvegarder       sauvegarde tout de suite
  restaurer <nom>   revient à une sauvegarde
  secours           agent sans téléphone ni code de secours
  arreter           arrête tout, sans rien effacer
FIN
    [ -z "$commande" ] || exit 1
    ;;
esac
