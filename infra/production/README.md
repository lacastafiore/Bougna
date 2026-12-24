# Bougna en ligne

Tout Bougna sur un seul serveur, avec Docker. La même installation convient à tout serveur Ubuntu
(2 processeurs, 8 Go de mémoire, 50 Go de disque au moins).

| Adresse              | Contenu                                      |
| -------------------- | -------------------------------------------- |
| `app.<domaine>`      | Application web                              |
| `api.<domaine>`      | API                                          |
| `admin.<domaine>`    | Back-office                                  |
| `fichiers.<domaine>` | Photos, et documents privés par liens signés |

**Version d'essai :** les paiements sont fictifs (`PAIEMENT_SIMULE_AUTORISE=oui`) et les SMS simulés.
N'y mettre ni vrais clients ni vraies pièces d'identité. Les emails, eux, partent vraiment, à toute
adresse inscrite.

## 1. Adresses

Chez le gestionnaire du domaine, ajouter quatre enregistrements **A** vers l'adresse IP du serveur :
`app`, `api`, `admin` et `fichiers`. Ne pas toucher aux autres enregistrements. Un enregistrement AAAA
(IPv6) éventuel doit désigner le même serveur.

## 2. Préparer le serveur

Se connecter en root avec une clé SSH, puis :

```bash
apt-get update && apt-get install -y git
git clone --branch develop https://github.com/lacastafiore/Bougna.git /opt/bougna
cd /opt/bougna/infra/production
./preparer-serveur.sh
```

Le script installe les mises à jour, le pare-feu et Docker, puis coupe la connexion par mot de passe.
**Garder la fenêtre ouverte** et vérifier qu'une nouvelle connexion marche avant de la fermer.

## 3. Installer

```bash
./bougna.sh installer
./bougna.sh administrateur
```

La première commande demande le domaine et la clé Resend, fabrique les secrets, vérifie les quatre
adresses, puis construit et démarre tout. Compter plusieurs minutes. La seconde crée le premier
administrateur ; prévoir ensuite un second administrateur dans l'écran Agents.

Les secrets sont dans `infra/production/.env`, sur le serveur seulement. **En garder une copie en lieu
sûr**, à part des sauvegardes : sans lui, les numéros d'encaissement et les documents sauvegardés sont
illisibles.

## 4. Au quotidien

| Commande                      | Effet                                                          |
| ----------------------------- | -------------------------------------------------------------- |
| `./bougna.sh etat`            | Services, place disponible, dernières sauvegardes              |
| `./bougna.sh journaux api`    | Messages de l'API (Ctrl + C pour sortir)                       |
| `./bougna.sh mettre-a-jour`   | Sauvegarde, télécharge `develop`, reconstruit et redémarre     |
| `./bougna.sh sauvegarder`     | Sauvegarde tout de suite                                       |
| `./bougna.sh restaurer <nom>` | Revient à une sauvegarde, après avoir sauvegardé l'état actuel |
| `./bougna.sh secours`         | Agent qui n'a plus ni téléphone ni code de secours             |
| `./bougna.sh arreter`         | Arrête tout, sans rien effacer (`demarrer` pour relancer)      |

Après une modification du `.env`, lancer `./bougna.sh demarrer`.

## Sauvegardes

Chaque nuit à 2 h UTC, la base et les fichiers sont copiés dans `infra/production/sauvegardes/`, gardés
14 jours. Elles sont **sur le même serveur** : en copier régulièrement ailleurs, par
exemple chaque semaine. Sur l'ordinateur, à la racine du projet :

```bash
node infra/production/copier-sauvegarde.mjs <dossier>
```

La commande copie la dernière sauvegarde, vérifie qu'elle est identique à celle du serveur et prévient
si elle a plus de deux jours. Elle n'efface jamais les anciennes copies. Par défaut, elle se connecte à
`root@api.bougna.co` avec la clé `~/.ssh/bougna_vps` (`--serveur` et `--cle` pour en changer).

Les sauvegardes contiennent des données personnelles : les garder sur un disque chiffré, et supprimer
les plus anciennes. Le `.env` du serveur n'y est pas : il se garde à part.

## Déménager

1. Ancien serveur : `./bougna.sh sauvegarder`, puis `./bougna.sh arreter`.
2. Nouveau serveur : étapes « Préparer », sans installer.
3. Copier dans `infra/production/` le `.env` et le dossier `sauvegardes/` de l'ancien.
4. Changer l'adresse IP des quatre enregistrements A.
5. `./bougna.sh installer` (le `.env` est conservé), puis `./bougna.sh restaurer <nom>`.

## À savoir

- La base, Redis et MinIO ne sont pas joignables depuis Internet ; seuls les ports 22, 80 et 443 le sont.
- L'image de MinIO est archivée et ne reçoit plus de corrections : avant de vrais clients, passer au
  stockage S3 d'un hébergeur, avec de vraies sauvegardes hors du serveur.
- `INDEXATION=non` garde l'application hors des moteurs de recherche.
