# Publicar y registrar en México 3D

El código ya está en https://github.com/AlejoReyna/Montemorelos3D. Faltan estos pasos, en orden.

## 1. Activar GitHub Pages

En https://github.com/AlejoReyna/Montemorelos3D/settings/pages elige "GitHub Actions" como fuente. Luego, en la pestaña Actions, vuelve a correr "Publicar visor en GitHub Pages" (o haz cualquier push a `main`).

Con `gh` desde tu Mac:

```sh
gh api -X POST repos/AlejoReyna/Montemorelos3D/pages -f build_type=workflow
gh workflow run pages.yml --repo AlejoReyna/Montemorelos3D
gh run watch --repo AlejoReyna/Montemorelos3D
```

El visor queda en https://alejoreyna.github.io/Montemorelos3D/. Ábrelo sin sesión en el teléfono y en la computadora antes del paso 2.

## 2. Fork de México 3D y PR con la ficha

```sh
git clone https://github.com/AlejoReyna/Montemorelos3D.git
gh repo fork CoyStan/mexico-3d --clone --remote
cd mexico-3d
git checkout -b montemorelos
cp ../Montemorelos3D/cities/montemorelos.json cities/montemorelos.json
python3 -m pip install -r requirements.txt
python3 scripts/validate_registry.py
npm --prefix web ci && npm --prefix web run build
git add cities/montemorelos.json
git commit -m "Agrega Montemorelos, Nuevo León"
git push -u origin montemorelos
gh pr create --repo CoyStan/mexico-3d --base main --head AlejoReyna:montemorelos \
  --title "Agrega Montemorelos, Nuevo León" --body-file ../Montemorelos3D/docs/PR_MEXICO_3D.md
```
