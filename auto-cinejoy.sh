
#!/usr/bin/env bash

set -e

echo "================================"
echo "       CINEJOY AUTO BUILDER"
echo "================================"

# Pastikan dijalankan dari root repository
if [ ! -f "build.js" ]; then
  echo "ERROR: Jalankan dari folder utama repository."
  exit 1
fi

# Jangan mulai jika rebase lain masih aktif
if [ -d ".git/rebase-merge" ] || [ -d ".git/rebase-apply" ]; then
  echo "Rebase sedang berlangsung."
  echo "Script akan menyelesaikan konflik Cinejoy."
  git checkout --theirs providers/cinejoy.js
  git add providers/cinejoy.js
  GIT_EDITOR=true git rebase --continue
fi

# Simpan perubahan provider lain yang belum di-commit
git stash push -m "cinejoy-auto-backup" -- providers/

# Ambil perubahan terbaru dari GitHub
git pull --rebase origin main

# Bangun hanya Cinejoy
node build.js cinejoy

# Stage hanya hasil build
git add providers/cinejoy.js

# Pastikan hanya file Cinejoy yang staged
STAGED=$(git diff --cached --name-only)

if [ "$STAGED" != "providers/cinejoy.js" ]; then
  echo "ERROR: Ada file lain yang ikut staged."
  git reset
  exit 1
fi

# Commit dan push
git commit -m "Update Cinejoy provider"

git push origin main

echo "================================"
echo "       CINEJOY SELESAI!"
echo "================================"

echo "Perubahan provider lain tersimpan di stash."
