#!/bin/bash
# Ícones com ?v=N: navegador e app instalado guardam o ícone pelo endereço; trocou a imagem, suba o N (aqui e nos manifests).
# Gera dist/index.html a partir de src/ e copia public/ (ícones, manifest e service worker do PWA) (um arquivo só, sem dependências).
set -e
cd "$(dirname "$0")"
mkdir -p dist
JS="src/i18n.js src/i18n-en.js src/core.js src/views1.js src/views2.js src/views3.js src/views4.js src/views5.js src/views6.js src/views7.js src/views8.js src/views9.js src/voz.js src/views10.js src/views11.js src/views12.js src/views13.js src/views14.js src/views15.js"
# page <saída> <manifest> <ícone do iPhone> <nome na tela inicial> <arquivos extras antes do client.js>
page() {
{
echo '<!doctype html>'
# endereço sem a barra final (.../prod): os caminhos relativos do app sairiam do /prod, então completa a barra antes de tudo
echo '<script>if(!/\/$|\.\w+$/.test(location.pathname))location.replace(location.pathname+"/"+location.search+location.hash)</script>'
echo "<html lang=\"pt-BR\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1,viewport-fit=cover\"><meta name=\"theme-color\" content=\"#0b0b0d\"><title>$4</title>"
echo "<link rel=\"manifest\" href=\"$2\"><link rel=\"apple-touch-icon\" href=\"$3?v=2\"><link rel=\"alternate icon\" type=\"image/png\" sizes=\"192x192\" href=\"icon-192.png?v=2\"><meta name=\"apple-mobile-web-app-capable\" content=\"yes\"><meta name=\"mobile-web-app-capable\" content=\"yes\"><meta name=\"apple-mobile-web-app-status-bar-style\" content=\"black-translucent\"><meta name=\"apple-mobile-web-app-title\" content=\"$4\">"
echo '<link rel="icon" type="image/svg+xml" href="favicon.svg?v=2">'
echo '<style>'; cat src/style.css; echo '</style></head><body>'
echo '<div id="bgimg"></div><div id="bgshade"></div><div id="app"></div><div id="toasts" aria-live="polite"></div><div id="shorts"></div><div id="music" class="off"><div class="mu-ui"></div><div class="mu-hidden"><div id="muPlayer"></div></div></div>'
echo '<script>'; cat $JS $5 src/client.js; echo '</script></body></html>'
} > "$1"
echo "ok: $1 ($(wc -c < "$1") bytes)"
}
page dist/index.html manifest.webmanifest apple-touch-icon.png Sigo ""
# o companion: página própria, só login, chat e voz (src/cp/), sem o código do app principal
{
echo '<!doctype html>'
echo '<script>if(!/\/$|\.\w+$/.test(location.pathname))location.replace(location.pathname+"/"+location.search+location.hash)</script>'
echo '<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,interactive-widget=resizes-content">'
echo '<meta name="theme-color" content="#0b0b0d" media="(prefers-color-scheme: dark)"><meta name="theme-color" content="#fbfbfa" media="(prefers-color-scheme: light)">'
echo '<title>Faísca · Sigo</title><link rel="manifest" href="companion.webmanifest"><link rel="apple-touch-icon" href="companion-touch.png?v=2"><link rel="icon" type="image/svg+xml" href="favicon.svg?v=2">'
echo '<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="Faísca">'
echo '<style>'; cat src/cp/cp.css; echo '</style></head><body><div id="cp"></div>'
echo '<script>'; cat src/cp/cp.js; echo '</script></body></html>'
} > dist/companion.html
echo "ok: dist/companion.html ($(wc -c < dist/companion.html) bytes)"
cp public/* dist/
