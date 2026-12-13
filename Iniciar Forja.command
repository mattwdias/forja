#!/bin/zsh
# Dois cliques para rodar a Forja: instala o que falta e sobe o servidor em http://localhost:3000
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.volta/bin:$HOME/.nvm/versions/node/$(ls $HOME/.nvm/versions/node 2>/dev/null | tail -1)/bin:$PATH"
if ! command -v node >/dev/null; then
  echo "Node.js não encontrado. Instale em https://nodejs.org (versão LTS) e rode de novo."; read; exit 1
fi
echo "Node $(node -v)"
if [ ! -d node_modules ]; then echo "Instalando dependências (só na primeira vez)…"; npm install || { echo "Falhou o npm install"; read; exit 1; }; fi
(sleep 4; open "http://localhost:3000") &
npm start
