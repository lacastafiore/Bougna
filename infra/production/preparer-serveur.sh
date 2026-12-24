#!/usr/bin/env bash
# Protège un serveur Ubuntu neuf : mises à jour, pare-feu, connexion par clé seulement.
# À lancer une fois, en root. Relançable sans risque.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

[ "$(id -u)" = 0 ] || { echo "À lancer en root." >&2; exit 1; }
# Couper le mot de passe sans clé enregistrée fermerait la porte pour tout le monde.
if ! grep -qE '^(ssh-|ecdsa-|sk-)' /root/.ssh/authorized_keys 2>/dev/null; then
  echo "Aucune clé SSH enregistrée : ajoutez la vôtre avant de continuer." >&2
  exit 1
fi

echo "→ Mises à jour"
apt-get update -q
apt-get upgrade -yq
apt-get install -yq git curl openssl ufw unattended-upgrades
printf 'APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\n' \
  >/etc/apt/apt.conf.d/20auto-upgrades

echo "→ Docker"
if ! docker compose version >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com -o /tmp/installer-docker.sh
  sh /tmp/installer-docker.sh
  rm /tmp/installer-docker.sh
fi
systemctl enable --now docker

echo "→ Mémoire de secours (2 Go)"
if [ -z "$(swapon --show --noheadings)" ]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >>/etc/fstab
fi

echo "→ Pare-feu : connexion, HTTP et HTTPS seulement"
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443
ufw --force enable

echo "→ Connexion par clé seulement"
# Le premier fichier lu l'emporte : 00 passe avant celui de l'hébergeur.
cat >/etc/ssh/sshd_config.d/00-bougna.conf <<'FIN'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
FIN
sshd -t
systemctl reload ssh
reglages_ssh="$(sshd -T)"
grep -q '^passwordauthentication no' <<<"$reglages_ssh" || { echo "Le mot de passe reste accepté : à vérifier." >&2; exit 1; }

echo
echo "✓ Serveur prêt. Gardez cette fenêtre ouverte et vérifiez la connexion dans une autre."
[ ! -f /var/run/reboot-required ] || echo "Un redémarrage est conseillé : reboot"
