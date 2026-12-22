# Publicar y registrar en México 3D

Nada de esto se ha hecho todavía. Son los pasos exactos, en orden.

## 1. Crear el repositorio y publicar el visor

```sh
cd montemorelos-3d
gh repo create AlejoReyna/montemorelos-3d --public --source . --remote origin --push
gh api -X POST repos/AlejoReyna/montemorelos-3d/pages -f build_type=workflow
gh workflow run pages.yml   # o espera al primer push, que ya lo dispara
gh run watch
```

El visor queda en https://alejoreyna.github.io/montemorelos-3d/. Ábrelo sin sesión en el teléfono y en la computadora antes del paso 2.

## 2. Fork de México 3D y PR con la ficha

```sh
gh repo fork CoyStan/mexico-3d --clone --remote
cd mexico-3d
git checkout -b montemorelos
cp ../montemorelos-3d/cities/montemorelos.json cities/montemorelos.json
python3 -m pip install -r requirements.txt
python3 scripts/validate_registry.py
npm --prefix web ci && npm --prefix web run build
git add cities/montemorelos.json
git commit -m "Agrega Montemorelos, Nuevo León"
git push -u origin montemorelos
gh pr create --repo CoyStan/mexico-3d --base main --head AlejoReyna:montemorelos \
  --title "Agrega Montemorelos, Nuevo León" --body-file ../montemorelos-3d/docs/PR_MEXICO_3D.md
```

También puedes aplicar `mexico-3d-montemorelos.patch` con `git am` en lugar del `cp`.
