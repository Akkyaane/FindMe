# FindMe — Commandes CI/CD

## Développement local

### Lancer la stack complète (API + PostgreSQL + pgAdmin)
```bash
docker compose -f servers/compose.yml up -d
```

### Arrêter la stack de développement
```bash
docker compose -f servers/compose.yml down
```

---

## Production

### Lancer la stack de production (image ghcr.io)
```bash
docker compose -f servers/compose.prod.yml up -d
```

---

## Watchtower (mise à jour automatique)

### Lancer Watchtower
```bash
docker compose -f servers/compose.watchtower.yml up -d
```

### Arrêter Watchtower
```bash
docker compose -f servers/compose.watchtower.yml down
```

### Suivre les logs Watchtower en temps réel
```bash
docker compose -f servers/compose.watchtower.yml logs -f watchtower
```

> `Scanned=1 Updated=0` → tout est à jour  
> `Scanned=1 Updated=1` → une nouvelle image a été détectée et le container a été redémarré

---

## Tests Bruno

### Installer Bruno CLI
```bash
npm install -g @usebruno/cli
```

### Lancer le test signUpWithValidTypes
```bash
cd bruno/FindMe
bru run "auth/signUpWithValidTypes.yml"
```

### Lancer tous les tests de la collection
```bash
cd bruno/FindMe
bru run --recursive
```

