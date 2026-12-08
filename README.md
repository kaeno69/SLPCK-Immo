# SLPCK Immo · v1

Nouvelle version de l'application de gestion des ménages, conçue comme le
**socle d'une famille d'applications** pour gérer vos appartements.

```
laeti/
├── apps/
│   └── menage/            ← l'appli Ménage (agent + gestionnaire), React + Vite
├── packages/
│   ├── core/              ← partagé : accès à l'API, types, dates, checklists, photos, notifications
│   └── ui/                ← partagé : design system (couleurs, typo, composants, icônes)
├── supabase/
│   ├── migrations/        ← schéma de la base (socle commun + tables ménage)
│   ├── functions/api/     ← l'API unique de toutes les applis (fonction Edge)
│   ├── setup_premier_compte.sql
│   └── tache_de_nuit.sql
└── .github/workflows/deploy.yml   ← publication automatique sur GitHub Pages
```

## Essayer sans rien installer

Une fois le site publié, ouvrez-le avec `?demo=agent` ou `?demo=admin` : l'appli
tourne sur des données fictives, sans serveur. Rien n'est enregistré.

## Mise en route

### 1. Supabase (base de données + API)

1. Créez un projet sur [supabase.com](https://supabase.com) (ou réutilisez l'actuel, voir « Reprise des données » plus bas).
2. **SQL Editor** › collez et exécutez `supabase/migrations/20261208000000_core.sql`.
3. Toujours dans le SQL Editor, exécutez `supabase/setup_premier_compte.sql` (modifiez d'abord le nom et le prénom).
   Il affiche **votre jeton gestionnaire** : gardez-le.
4. Installez la [CLI Supabase](https://supabase.com/docs/guides/cli), puis dans ce dossier :
   ```bash
   supabase login
   supabase link --project-ref VOTRE-PROJET
   npx web-push generate-vapid-keys          # clés des notifications
   supabase secrets set VAPID_PUBLIC_KEY=… VAPID_PRIVATE_KEY=… VAPID_SUBJECT=mailto:vous@exemple.fr CRON_SECRET=une-phrase-secrete
   supabase functions deploy api --no-verify-jwt
   ```
5. Ouvrez `supabase/tache_de_nuit.sql`, remplacez `<PROJET>` et `<CRON_SECRET>`, puis exécutez-le :
   les calendriers se synchronisent toutes les heures et les photos de plus de 30 jours sont supprimées.

### 2. GitHub (le site)

1. Créez un nouveau dépôt (par exemple `mylaeti`) et envoyez-y ce dossier.
2. **Settings › Pages** › Source : **GitHub Actions**.
3. **Settings › Secrets and variables › Actions › Variables** › ajoutez
   `VITE_API_URL` = `https://VOTRE-PROJET.supabase.co/functions/v1/api`.
4. Chaque envoi sur `main` publie le site. Votre lien gestionnaire :
   `https://VOTRE-COMPTE.github.io/mylaeti/?t=VOTRE_JETON`.
   Depuis l'onglet **Agents**, vous envoyez à chaque agent son propre lien.

### Travailler en local

```bash
npm install
cp apps/menage/.env.example apps/menage/.env    # puis renseignez VITE_API_URL
npm run dev                                      # http://localhost:5173/?demo=admin
```

## Ce qui change par rapport à la v1

- **Design entièrement revu** : typographies lisibles en un coup d'œil sur le terrain
  (Atkinson Hyperlegible, Bricolage Grotesque), missions présentées en « porte-clés »
  avec l'heure en grand, mode sombre soigné, mise en page large avec menu latéral
  pour le gestionnaire sur ordinateur.
- **Parcours agent guidé** : chaque mission affiche ses 4 étapes (photos avant,
  checklist, photos après, validation) et met en avant la prochaine à faire.
- **Bouton retour du téléphone** pris en charge dans toute l'appli.
- **Code découpé** en modules réutilisables au lieu d'un seul fichier de 1 260 lignes.
- **Serveur réécrit et documenté**, avec un modèle de données pensé pour plusieurs applis.

Toutes les fonctions de la v1 sont reprises : planning semaine/mois, missions
particulières, checklists par pièce, photos avant/après par pièce, stock et
réapprovisionnement, signalements avec photos, appel d'urgence, notifications,
abonnement agenda, synchronisation Airbnb/Booking, validation, archives photos
30 jours, récap mensuel + export CSV, comptes clients.

## Ajouter une nouvelle application

Le socle est fait pour ça. Pour une appli « Finances » par exemple :

1. **Base** : une nouvelle migration avec ses tables, reliées à `accounts.id` et `properties.id`.
2. **API** : un fichier `supabase/functions/api/finances.ts` avec ses actions, enregistré
   dans `APPS` (fichier `index.ts`). Les liens d'accès, les notifications et les photos
   sont déjà gérés.
3. **Interface** : un dossier `apps/finances` qui réutilise `@laeti/core` et `@laeti/ui`.
   Le même lien d'accès fonctionne pour toutes les applis (le champ `apps` d'un jeton
   permet de limiter un agent à l'appli Ménage).

## Reprise des données de la v1

L'ancien serveur (`menage-api`) n'étant pas dans le dépôt, je n'ai pas vu la structure
de ses tables. Envoyez-moi son schéma (Supabase › Database › Tables, ou un export SQL
sans les données) et j'écrirai le script de reprise. Il pourra aussi **conserver les
liens actuels** des agents et des clients en recopiant leurs jetons dans `access_tokens`,
pour que personne n'ait à changer de lien.
