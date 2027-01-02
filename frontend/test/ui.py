"""Passa pelo app como uma pessoa: cadastro, todas as telas e as ações principais, conferindo cada uma na API.

Uso: python3 frontend/test/ui.py <url> <pasta-de-prints> [navegador]
Só num servidor de teste, com banco próprio (veja o AGENTS.md): cria uma conta e enche de dados.
Precisa do Playwright (pip install playwright). [navegador]: caminho do Chrome, se não for o do Playwright.
"""
import os
import re
import sys
import time

from playwright.sync_api import sync_playwright

URL, OUT = sys.argv[1].rstrip('/'), sys.argv[2]
BROWSER = sys.argv[3] if len(sys.argv) > 3 else None
ROUTES = ['dashboard', 'calendar', 'identity', 'vision-board', 'goals', 'routine', 'checklist', 'diary', 'notes', 'vices', 'channelings', 'egos',
          'challenges', 'quests', 'workouts', 'finance', 'videos', 'profile']  # PERSONAS DESLIGADAS: 'personas'
IMAGE = os.path.join(os.path.dirname(__file__), '..', 'public', 'icon-192.png')
IGNORED = ('ytimg', 'youtube', 'ERR_')
os.makedirs(OUT, exist_ok=True)
errors, passed = [], 0


def main(p):
    browser = p.chromium.launch(executable_path=BROWSER)
    context = browser.new_context(viewport={'width': 1360, 'height': 900}, timezone_id='America/Sao_Paulo', locale='pt-BR', service_workers='block')
    context.add_init_script("localStorage.setItem('forja.lang', 'pt')")
    page = context.new_page()
    page.set_default_timeout(5000)
    watch(page, 'computador')

    def shot(name, full=False): page.screenshot(path=f'{OUT}/{name}.png', full_page=full)
    def button(name, exact=False): return page.get_by_role('button', name=name, exact=exact)
    def dialog(): return page.locator('.modal').last
    def token(): return page.evaluate("localStorage.getItem('forja.token')")
    def api(path): return context.request.get(f'{URL}/api/{path}', headers={'Authorization': f'Bearer {token()}'}).json()

    def close():
        for _ in range(6):
            if not page.locator('.overlay').count(): return
            page.keyboard.press('Escape'); page.wait_for_timeout(200)

    def go(screen):
        page.evaluate(f"location.hash = '#/{screen}'"); page.wait_for_timeout(700)

    def step(name, screen, action, check=lambda: True):
        """Abre a tela, faz a ação e espera a API confirmar."""
        global passed
        try:
            close()
            if screen: go(screen)
            action()
            deadline = time.time() + 5
            while not check():
                if time.time() > deadline: raise AssertionError('a API não mostra a mudança')
                page.wait_for_timeout(150)
            passed += 1
        except Exception as error:  # noqa: BLE001 (a próxima ação roda mesmo assim)
            errors.append(f'AÇÃO {name}: {str(error)[:260]}'); shot('erro-' + re.sub(r'\W+', '-', name))

    # ---------- conta nova ----------
    page.goto(URL); shot('login')
    def register():
        page.get_by_text('Criar conta').click()
        page.fill('[name=name]', 'Pessoa de Teste'); page.fill('[name=email]', f'ui{int(time.time())}@x.com'); page.fill('[name=password]', 'segredo123')
        page.locator('button[type=submit]').click()
        page.get_by_text('Explorar com dados de exemplo').wait_for()
        shot('boas-vindas')
        page.get_by_text('Explorar com dados de exemplo').click()
        page.wait_for_function("document.querySelector('sigo-shell')"); page.wait_for_timeout(1200); shot('preludio')
    step('cadastro e dados de exemplo', None, register, lambda: api('habits'))
    if errors: return
    page.reload(); page.wait_for_timeout(1500); leave_prelude(page)

    # ---------- todas as telas ----------
    for route in ROUTES: go(route); close(); shot('tela-' + route, full=True)

    # ---------- as ações ----------
    def state(): return api('state')
    def save(): dialog().locator('.btn.pri').last.click()

    def new_habit():
        button('Novo hábito').first.click(); page.fill('[placeholder^="Ex: treinar, ler"]', 'Hábito de teste'); save()
    def habit_done():
        now = state(); habit = find(now['habits'], label='Hábito de teste')
        return bool(habit and find(now['habit_logs'], habit_id=habit['id'], day=now['today'], value=1))
    step('novo hábito', 'checklist', new_habit, lambda: find(state()['habits'], label='Hábito de teste'))
    step('marcar hábito', 'checklist', lambda: page.locator('button[aria-label*="Hábito de teste"].check').first.click(), habit_done)
    step('desmarcar hábito', 'checklist', lambda: page.locator('button[aria-label*="Hábito de teste"].check').first.click(), lambda: not habit_done())

    def goal(): return find(state()['goals'], title='Meta de teste')
    def new_goal():
        button('Nova meta').first.click(); page.fill('[placeholder^="Ex: correr uma meia"]', 'Meta de teste')
        page.fill('[placeholder^="O motivo"]', 'Porque sim'); shot('janela-meta'); save()
    step('nova meta', 'goals', new_goal, goal)
    card = page.locator('sigo-goal-card').filter(has_text='Meta de teste')
    def new_action(): card.get_by_role('button', name='Ação', exact=True).click(); dialog().locator('input').first.fill('Passo de teste'); save()
    step('nova ação', 'goals', new_action, lambda: find(goal()['actions'], title='Passo de teste'))
    step('ação feita', 'goals', lambda: card.locator('button[aria-label*="Passo de teste"].check').click(), lambda: find(goal()['actions'], title='Passo de teste')['status'] == 'done')
    def edit_identity():
        button('Editar').first.click(); dialog().locator('textarea').first.fill('Alguém de teste'); save()
    step('quem eu sou', 'identity', edit_identity, lambda: state()['settings']['identity']['who_i_am'] == 'Alguém de teste')
    def last_review(): return max((week for week in state()['weekly_plans'] if week['review']['reviewed_at']), key=lambda week: week['week_start'])['review']
    def review_week():
        button('Revisar esta semana').first.click(); dialog().get_by_role('button', name='Bem', exact=True).click(); dialog().locator('button').filter(has_text='Meta de teste').click(); shot('janela-revisao'); save()
    step('revisar a semana', 'identity', review_week, lambda: last_review()['feeling'] == 4 and last_review()['rethink'] == [goal()['id']])
    step('ainda quero a meta', 'goals', lambda: (card.locator('.gl-rethink').wait_for(), shot('meta-repensar'), card.get_by_role('button', name='Ainda quero').click()), lambda: last_review()['rethink'] == [] and last_review()['feeling'] == 4)
    def delete_goal(): card.get_by_role('button', name='Apagar').first.click(); save_danger()
    def save_danger(): dialog().locator('.btn').last.click()
    step('apagar meta', 'goals', delete_goal, lambda: not goal())

    def new_block(): page.locator('sigo-page-head .btn.pri').click(); page.fill('[placeholder^="Ex: academia"]', 'Bloco de teste'); save()
    step('novo bloco na rotina', 'routine', new_block, lambda: find(state()['routine_blocks'], name='Bloco de teste'))

    def new_vision():
        page.locator('sigo-page-head .btn.pri').click(); dialog().get_by_role('button', name='Imagem').click()
        with page.expect_file_chooser() as chooser: dialog().locator('label[sigoFile]').click()
        chooser.value.set_files(IMAGE); page.wait_for_timeout(500); dialog().locator('textarea').fill('O que isso representa'); shot('janela-vision'); save()
    step('foto no vision board', 'vision-board', new_vision, lambda: (find(state()['vision_items'], text='O que isso representa') or {}).get('image'))

    def write_diary():
        page.locator('sigo-page-head .btn.pri').click(); page.fill('[placeholder^="Descarregue"]', 'Hoje foi um dia de teste')
        dialog().locator('sigo-emotion-picker button').first.click(); shot('janela-diario'); save()
    step('diário', 'diary', write_diary, lambda: find(state()['diary'], text='Hoje foi um dia de teste'))

    def note(): return find(api('notes?limit=1000'), title='Nota de teste')
    def new_note():
        button('Nova nota').first.click(); page.fill('[placeholder="Título"]', 'Nota de teste'); page.fill('sigo-note-editor textarea', '## Parte\n- [ ] tarefa\n**negrito** e [[Outra nota]]')
    step('nota salva sozinha', 'notes', new_note, lambda: note() and '[[Outra nota]]' in api('notes/' + note()['id'])['body'])
    step('ler a nota', None, lambda: (page.locator('sigo-note-editor .tabs button').filter(has_text='Ler').click(), page.locator('sigo-note-editor .md h2').wait_for(), shot('nota')))
    def download_note():
        with page.expect_download() as info: page.locator('sigo-note-editor [title="Baixar em .md"]').click()
        assert info.value.suggested_filename == 'Nota de teste.md', info.value.suggested_filename
        with open(info.value.path(), encoding='utf-8') as file: assert file.read() == api('notes/' + note()['id'])['body']
    step('baixar a nota', None, download_note)
    step('mapa das notas', 'notes', lambda: (page.locator('sigo-page-head .tabs button, .tabs button').filter(has_text='Mapa').first.click(), page.locator('sigo-notes-map').wait_for(), page.wait_for_timeout(800), shot('mapa')))

    def relapse_count(): return sum(len(vice['relapses']) for vice in state()['vices'])
    def relapse():
        page.locator('.btn').filter(has_text='recaída').first.click(); dialog().get_by_text('Tédio').click()
        box = dialog().locator('.vc-hold').bounding_box(); page.mouse.move(box['x'] + 40, box['y'] + 20); page.mouse.down(); page.wait_for_timeout(1700); page.mouse.up()
    before = relapse_count()
    step('recaída (segurar o botão)', 'vices', relapse, lambda: relapse_count() == before + 1)
    def review(): button('Revisar').first.click(); dialog().locator('textarea, input').first.fill('Aprendi algo'); shot('revisao'); save()
    step('revisar a recaída', 'vices', review, lambda: any(item['reason'] and 'evis' in item['reason'] for item in state()['xp_events']))

    def channel():
        button('Canalizar').first.click(); button('Pular').click(); dialog().locator('.cf-action').first.click()
        button('Vou fazer isso').click(); shot('canalizar'); button('Fiz').click(); dialog().get_by_role('button', name='Registrar').click()
    channelings = len(state()['channelings'])
    step('canalização', 'channelings', channel, lambda: len(state()['channelings']) == channelings + 1)

    step('reflexão dos egos', 'egos', lambda: page.locator('sigo-egos button.sg').click(), lambda: find(state()['ego_reflections'], day=state()['today'], winner='good'))
    def rules(): return sum(len(day) if isinstance(day, list) else 1 for challenge in state()['challenges'] for day in challenge['checks'])
    checks = rules()
    step('regra do desafio', 'challenges', lambda: page.locator('sigo-challenges .check:not(.on)').first.click(), lambda: rules() != checks or str(state()['challenges']))

    def quest(): return find(state()['quests'], title='Quest de teste')
    def new_quest():
        button('Nova quest').first.click(); page.fill('[placeholder^="Ex: puxar assunto"]', 'Quest de teste'); page.fill('[placeholder^="Escolher o lugar"]', 'Um\nDois'); save()
    step('nova quest', 'quests', new_quest, quest)
    step('concluir quest', 'quests', lambda: page.locator('sigo-quest-card').filter(has_text='Quest de teste').get_by_role('button', name='Concluir').click(), lambda: quest()['status'] == 'completed')
    quests = len(state()['quests'])
    step('gerar quest', 'quests', lambda: (button('Gerar quest').first.click(), page.wait_for_timeout(1500), shot('gerar-quest'), save()), lambda: len(state()['quests']) == quests + 1)

    def workout():
        page.locator('sigo-plan-card').get_by_role('button', name='Começar').first.click(); dialog().locator('.check').first.click(); shot('treino'); button('Finalizar treino').click()
    sessions = len(state()['workout_sessions'])
    step('treino', 'workouts', workout, lambda: len(state()['workout_sessions']) == sessions + 1)

    def expense(): button('Nova entrada').click(); dialog().locator('input').first.fill('12,50'); shot('janela-financas'); save()
    step('gasto', 'finance', expense, lambda: find(state()['finance']['entries'], amount=12.5))

    step('buscar vídeo', 'videos', lambda: (page.locator('sigo-search-field input').fill('ingles'), page.keyboard.press('Enter'), page.wait_for_timeout(500), shot('videos-busca')))

    def settings(): return state()['settings']
    step('nome', 'profile', lambda: (button('Editar nome').click(), dialog().locator('input').fill('Outro Nome'), save()), lambda: state()['user']['name'] == 'Outro Nome')
    step('cor de destaque', 'profile', lambda: page.locator('.swl').nth(2).click(), lambda: settings()['accent_color'] != '#ffffff')
    step('fundo do app', 'profile', lambda: page.locator('.ptile').filter(has_text='Nenhum').click(), lambda: settings()['background_preset'] == 'none')
    def avatar():
        with page.expect_file_chooser() as chooser: page.locator('.ptile.up').first.click()
        chooser.value.set_files(IMAGE)
    step('foto de perfil', 'profile', avatar, lambda: settings()['avatar_url'])
    step('desligar módulo', 'profile', lambda: page.locator('sigo-modules-card [aria-label="Vídeos"]').click(), lambda: settings()['modules'].get('videos') is False)
    step('religar módulo', 'profile', lambda: page.locator('sigo-modules-card [aria-label="Vídeos"]').click(), lambda: settings()['modules'].get('videos') is not False)

    # ---------- extensões: no menu "…" ----------
    def added(): return [extension['id'] for extension in state()['extensions'] if extension['added']]
    def in_menu(name): return page.locator('#more .mm-extension').filter(has_text=name).count()
    def extensions():
        button('Mais telas').click(); page.locator('#more .mm-extension').filter(has_text='Sigo Companion').wait_for()
        page.wait_for_timeout(300); shot('menu-extensoes'); page.locator('#more').get_by_role('button', name='Extensões').click(); page.wait_for_timeout(300); shot('janela-extensoes')
        button('Tirar Sigo Companion do menu').click()
    step('tirar uma extensão', 'dashboard', extensions, lambda: 'companion' not in added())
    step('saiu do menu', 'goals', lambda: button('Mais telas').click(), lambda: page.locator('#more').count() and not in_menu('Sigo Companion'))
    def add_back():
        page.keyboard.press('Escape'); button('Mais telas').click(); page.locator('#more').get_by_role('button', name='Extensões').click()
        dialog().locator('.item').filter(has_text='Sigo Companion').get_by_role('button', name='Adicionar').click()
    step('adicionar uma extensão', 'dashboard', add_back, lambda: 'companion' in added())
    if any(extension['id'] == 'teacher' for extension in state()['extensions']):
        step('os dois no menu', 'goals', lambda: (button('Mais telas').click(), page.wait_for_timeout(300), shot('menu-duas-extensoes')), lambda: in_menu('Teacher') and in_menu('Sigo Companion')); page.keyboard.press('Escape')

    fingerprint = context.new_cdp_session(page); fingerprint.send('WebAuthn.enable')
    fingerprint.send('WebAuthn.addVirtualAuthenticator', {'options': {
        'protocol': 'ctap2', 'transport': 'internal', 'hasResidentKey': True, 'hasUserVerification': True, 'isUserVerified': True, 'automaticPresenceSimulation': True}})
    def set_up_biometrics():
        page.locator('sigo-account-card').get_by_role('button', name='Entrar com biometria').click(); dialog().locator('[name=password]').fill('senha errada')
        button('Cadastrar este aparelho').click(); page.get_by_text('Senha incorreta').wait_for(); errors[:] = [error for error in errors if '401' not in error]; dialog().locator('[name=password]').fill('segredo123')
        button('Cadastrar este aparelho').click(); dialog().get_by_role('button', name='Remover').wait_for(); shot('biometria')
    step('cadastrar a biometria (a senha errada não desloga)', 'profile', set_up_biometrics, lambda: len(api('auth/passkeys')) == 1)
    def enter_with_biometrics():
        page.evaluate("localStorage.removeItem('forja.token')"); page.reload(); button('Entrar com biometria').click(); page.locator('sigo-shell').wait_for(); leave_prelude(page)
    step('entrar com a biometria', None, enter_with_biometrics, lambda: api('auth/passkeys')[0]['last_used_at'])
    def new_token():
        button('Criar token de API').click(); dialog().locator('input').fill('agente'); button('Criar', exact=True).click(); dialog().get_by_text('Token criado').wait_for(); shot('token')
    step('token de API', 'profile', new_token, lambda: find(api('auth/tokens'), name='agente'))
    def backup():
        with page.expect_download() as download: button('Exportar tudo').click()
        download.value.save_as(f'{OUT}/backup.zip')
    step('exportar o backup', 'profile', backup)
    def restore():
        with page.expect_file_chooser() as chooser: page.locator('label[sigoFile]').filter(has_text='Importar backup').click()
        chooser.value.set_files(f'{OUT}/backup.zip'); page.wait_for_timeout(500); shot('janela-backup'); save_danger(); page.wait_for_timeout(1500)
    step('restaurar o backup', 'profile', restore, lambda: note() and goal() is None and state()['user']['name'])

    # PERSONAS DESLIGADAS (veja frontend/src/app/app.routes.ts)
    # def new_persona(): button('Usar modelo').first.click(); page.wait_for_timeout(500); dialog().locator('.ps-hit:enabled').first.click(); button('Criar persona').click()
    # step('persona de um modelo', 'personas', new_persona, lambda: len(api('personas')) == 1 and api('personas')[0]['sources'])
    # def talk():
    #     page.locator('.ps-card').filter(has=page.get_by_role('button', name='Editar')).get_by_role('button', name='Conversar').first.click()
    #     page.locator('.askbar-in').wait_for(); page.wait_for_timeout(400); shot('conversa-persona')
    # step('conversar com a persona', 'personas', talk)
    # def pick_persona():
    #     page.locator('.askbar-who').click(); page.locator('.pm').wait_for(); shot('menu-personas'); page.locator('.pm button').nth(1).click(); page.wait_for_timeout(500)
    #     page.locator('.askbar-in').fill('oi, persona'); page.keyboard.press('Enter')
    # step('escolher a persona na barra', 'dashboard', pick_persona, lambda: any((item['persona'] or {}).get('id') == api('personas')[0]['id'] for item in api('assistant/conversations')))
    # step('voltar ao Sigo pela barra', 'dashboard', lambda: (page.locator('.askbar-who').click(), page.locator('.pm button').first.click(), page.locator('.askbar-who').filter(has_text='Sigo').wait_for()))
    def ask():
        field = page.locator('.askbar-in'); field.fill('oi'); page.keyboard.press('Enter'); page.locator('sigo-chat-message').first.wait_for()
        button('Nova conversa').click(); button('Nova conversa').wait_for(state='detached') # sem esperar a resposta: conversa vazia, sem o botão
        field.fill('o que falta hoje?'); page.keyboard.press('Enter'); page.wait_for_timeout(2500); shot('conversa')
        asked = [item.inner_text() for item in page.locator('sigo-chat-message').all()]; assert len(asked) == 2 and 'o que falta hoje?' in asked[0], asked
    step('perguntar ao Sigo', 'dashboard', ask, lambda: api('assistant/conversations'))

    def offline():
        context.set_offline(True)
        try:
            page.locator('.askbar-in').fill('mensagem sem internet'); page.keyboard.press('Enter'); page.locator('.toast.offline').wait_for(); page.wait_for_timeout(500); shot('sem-conexao')
            assert page.input_value('.askbar-in') == 'mensagem sem internet', 'a mensagem se perdeu'
            requests = []; page.on('request', lambda request: requests.append(request.url)); go('notes'); go('videos'); page.wait_for_timeout(3000)
            assert len(requests) < 40, f'{len(requests)} pedidos em 4 s sem internet'
        finally: context.set_offline(False)
    step('sem conexão: avisa, não perde o texto, não repete em loop e volta sozinho', 'dashboard', offline, lambda: not page.locator('.toast.offline').count())

    # ---------- inglês: conta com dados de exemplo em inglês, então o que sobra em português é texto do app ----------
    headers = {'x-lang': 'en'}
    account = context.request.post(f'{URL}/api/auth/register', headers=headers, data={'name': 'Test Person', 'email': f'en{int(time.time())}@x.com', 'password': 'secret123'}).json()
    english = browser.new_context(viewport={'width': 1360, 'height': 900}, timezone_id='America/Sao_Paulo', locale='en-US', service_workers='block')
    english.add_init_script(f"localStorage.setItem('forja.lang', 'en'); localStorage.setItem('forja.token', '{account['token']}')")
    en = english.new_page(); watch(en, 'inglês'); en.goto(URL); en.wait_for_timeout(1500)
    headers['Authorization'] = f"Bearer {account['token']}"
    def welcome():
        main = en.locator('sigo-onboarding .btn.pri')
        en.get_by_role('button', name='Start from scratch').click(); en.locator('sigo-onboarding textarea').fill('Someone present'); en.get_by_role('button', name='Family').click(); main.click()
        en.locator('sigo-onboarding input').first.fill('Sleep better'); main.click(); en.locator('.preset').last.click()
        for chosen in range(2): en.locator('sigo-onboarding .btn.pri').click(); en.wait_for_timeout(400); en.locator('sigo-onboarding .chip').nth(chosen).click()
        en.locator('sigo-onboarding .btn.pri').click(); en.locator('sigo-shell').wait_for()
    step('boas-vindas em inglês', None, welcome, lambda: find(context.request.get(f'{URL}/api/habits', headers=headers).json(), label='Work out') and [goal['title'] for goal in context.request.get(f'{URL}/api/goals', headers=headers).json()] == ['Sleep better'])
    untranslated = en.evaluate('[...sigoTranslator.missing]')
    context.request.post(f'{URL}/api/demo', headers=headers); en.reload(); en.wait_for_timeout(1500); leave_prelude(en)
    for route in ROUTES: en.evaluate(f"location.hash = '#/{route}'"); en.wait_for_timeout(700)
    missing = [text for text in {*untranslated, *en.evaluate('[...sigoTranslator.missing]')} if re.search(r'[ãõçáéíóúâêô]| (de|da|do|para|com|sem|que) ', text, re.I)]
    print(f'Sem inglês: {len(missing)}', *missing, sep='\n  ')

    # ---------- celular ----------
    mobile = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, timezone_id='America/Sao_Paulo', locale='pt-BR', service_workers='block')
    mobile.add_init_script(f"localStorage.setItem('forja.lang', 'pt'); localStorage.setItem('forja.token', '{token()}')")
    phone = mobile.new_page(); watch(phone, 'celular'); phone.goto(URL); phone.wait_for_timeout(1500); leave_prelude(phone)
    for route in ROUTES:
        phone.evaluate(f"location.hash = '#/{route}'"); phone.wait_for_timeout(700)
        width = phone.evaluate('document.documentElement.scrollWidth')
        if width > 390: errors.append(f'celular: {route} passa da largura da tela ({width}px)')
        phone.screenshot(path=f'{OUT}/celular-{route}.png')
    browser.close()


def watch(page, where):
    page.on('pageerror', lambda error: errors.append(f'{where}: {error}'))
    page.on('console', lambda message: errors.append(f'{where}: {message.text}') if message.type == 'error' and not any(word in message.text + message.location.get('url', '') for word in IGNORED) else None)


def leave_prelude(page):
    skip = page.locator('sigo-prelude button')
    if skip.count(): skip.last.click(); page.wait_for_timeout(700)


def find(items, **fields): return next((item for item in items if all(item.get(key) == value for key, value in fields.items())), None)


with sync_playwright() as playwright: main(playwright)
print(f'{passed} ações ok, {len(errors)} erros')
for error in errors: print('  ' + error)
sys.exit(1 if errors else 0)
