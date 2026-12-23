#!/usr/bin/env bash
# Sauvegarde la base et les fichiers. Tourne dans le conteneur « sauvegarde ».
set -euo pipefail
umask 077

DOSSIER=/sauvegardes
JOURS="${JOURS_CONSERVES:-14}"

sauvegarder() {
  local nom provisoire
  nom="$(date -u +%Y%m%d-%H%M%S)"
  provisoire="$DOSSIER/.en-cours-$nom"
  rm -rf "$DOSSIER"/.en-cours-*
  mkdir -p "$provisoire"
  pg_dump --format=custom --file="$provisoire/base.dump"
  # Une sauvegarde illisible ne doit pas passer pour bonne.
  pg_restore --list "$provisoire/base.dump" >/dev/null
  # 1 = un fichier a changé pendant la copie : la sauvegarde reste utilisable.
  tar -czf "$provisoire/fichiers.tar.gz" -C /fichiers . || [ $? -eq 1 ]
  mv "$provisoire" "$DOSSIER/$nom"
  # Seulement après une réussite : une panne prolongée n'efface pas les dernières bonnes.
  find "$DOSSIER" -mindepth 1 -maxdepth 1 -type d -name '20*' -mtime "+$JOURS" -exec rm -rf {} +
  echo "Sauvegarde $nom terminée ($(du -sh "$DOSSIER/$nom" | cut -f1))"
}

restaurer() {
  local source="$DOSSIER/$1"
  [ -f "$source/base.dump" ] && [ -f "$source/fichiers.tar.gz" ] || {
    echo "Sauvegarde incomplète : $1" >&2
    exit 1
  }
  pg_restore --list "$source/base.dump" >/dev/null
  tar -tzf "$source/fichiers.tar.gz" >/dev/null
  # Dans une base à part, échangée à la fin : un échec laisse la base actuelle intacte.
  dropdb --if-exists --force --maintenance-db=postgres bougna_restauree
  createdb --maintenance-db=postgres --template=template0 bougna_restauree
  pg_restore --exit-on-error --no-owner --dbname=bougna_restauree "$source/base.dump"
  dropdb --if-exists --force --maintenance-db=postgres "$PGDATABASE"
  psql --quiet --dbname=postgres --set=ON_ERROR_STOP=1 \
    --command="ALTER DATABASE bougna_restauree RENAME TO \"$PGDATABASE\""
  find /fichiers -mindepth 1 -delete
  tar -xzf "$source/fichiers.tar.gz" -C /fichiers
  echo "Sauvegarde $1 restaurée"
}

case "${1:-}" in
  maintenant) sauvegarder ;;
  restaurer) restaurer "$2" ;;
  chaque-nuit)
    trap 'exit 0' TERM INT
    while true; do
      attente=$(($(date -u -d '02:00 tomorrow' +%s) - $(date -u +%s)))
      # Avant 2 h du matin, la prochaine sauvegarde est pour aujourd'hui.
      [ "$attente" -gt 86400 ] && attente=$((attente - 86400))
      sleep "$attente" &
      wait $!
      # Dans un autre processus : un échec n'arrête pas les nuits suivantes.
      bash "$0" maintenant || echo "ÉCHEC de la sauvegarde" >&2
      sleep 60
    done
    ;;
  *) echo "Usage : maintenant | restaurer <nom> | chaque-nuit" >&2; exit 1 ;;
esac
